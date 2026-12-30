const express = require("express");

const { Customer } = require("../../models/Customer");
const { Invoice } = require("../../models/Invoice");
const { PurchaseOrder } = require("../../models/PurchaseOrder");
const { SuratJalan } = require("../../models/SuratJalan");
const { sanitizeInvoice } = require("../invoice/sanitize-invoice");
const { sanitizeSuratJalan } = require("../surat-jalan/sanitize-surat-jalan");
const { sanitizePurchaseOrder } = require("./sanitize-purchase-order");
const {
  buildSalesOrderWorkflow,
  indexSalesOrderRelations,
  salesOrderWorkflowStatuses,
} = require("../../utils/sales-order-workflow");

const router = express.Router();

const { randomUUID } = require("node:crypto");
const snapshots = new Map();
const pageSize = 10;

function normalize(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

async function buildIndex(query, customers) {
  const criteria = {};
  if (query.customerId) criteria.namaCustomer = String(query.customerId);
  const [orders, deliveries, invoices] = await Promise.all([
    PurchaseOrder.find(criteria, "noPo tanggalPo namaCustomer nominalPo barang workflowStatusManual workflowStatusManualFingerprint")
      .sort({ createdAt: -1, _id: -1 }).lean(),
    SuratJalan.find({}, "noPo noSuratJalan barang updatedAt").lean(),
    Invoice.find({}, "noPo noPoList noInvoice noSuratJalan barang subtotal grandTotal ppnAmount isPaid updatedAt").lean(),
  ]);
  const relations = indexSalesOrderRelations(deliveries, invoices);
  const names = new Map(customers.map(row => [String(row._id), row.nama]));
  const groups = Object.fromEntries(salesOrderWorkflowStatuses.map(status => [status, []]));
  const search = normalize(query.search);
  let totalNominal = 0;
  for (const order of orders) {
    const amount = Number(order.nominalPo || 0);
    if (amount < Number(query.nominalMin ?? -Infinity) || amount > Number(query.nominalMax ?? Infinity)) continue;
    if (query.month && !new Date(order.tanggalPo).toJSON()?.startsWith(String(query.month))) continue;
    const key = normalize(order.noPo);
    const linkedDeliveries = relations.suratJalanByNoPo.get(key) || [];
    const linkedInvoices = relations.invoiceByNoPo.get(key) || [];
    if (search) {
      const text = [order.noPo, names.get(String(order.namaCustomer)) || order.namaCustomer,
        ...linkedDeliveries.map(row => row.noSuratJalan),
        ...linkedInvoices.map(row => row.noInvoice)].filter(Boolean).join(" ");
      if (!normalize(text).includes(search)) continue;
    }
    const { status } = buildSalesOrderWorkflow(order, linkedDeliveries, linkedInvoices);
    if (query.status && query.status !== status) continue;
    totalNominal += amount;
    groups[status].push({
      id: order._id,
      deliveries: linkedDeliveries.map(row => row._id),
      invoices: linkedInvoices.map(row => row._id),
    });
  }
  return { groups, totalNominal };
}

router.get("/dashboard", async (req, res) => {
  const { column, offset = "0", snapshot } = req.query;
  const start = Number(offset);
  if ((column !== undefined && !salesOrderWorkflowStatuses.includes(column)) || !Number.isSafeInteger(start) || start < 0) {
    return res.status(400).json({ message: "Invalid dashboard page" });
  }
  try {
    const customers = await Customer.find({}, "nama defaultPaymentTerm").sort({ nama: 1 }).lean();
    // Keep only IDs for subsequent pages. A new dashboard request always rebuilds the index.
    const filterKey = JSON.stringify([req.query.month, req.query.customerId, req.query.status,
      req.query.nominalMin, req.query.nominalMax, req.query.search]);
    let index = column && snapshots.get(snapshot);
    if (!index || index.filterKey !== filterKey || index.expires < Date.now()) {
      index = { ...await buildIndex(req.query, customers), filterKey, token: randomUUID(), expires: Date.now() + 120000 };
      if (snapshots.size >= 12) snapshots.delete(snapshots.keys().next().value);
      snapshots.set(index.token, index);
    }
    const statuses = column ? [column] : salesOrderWorkflowStatuses;
    const page = statuses.flatMap(status => index.groups[status].slice(start, start + pageSize));
    const [purchaseOrders, suratJalanList, invoiceList] = await Promise.all([
      PurchaseOrder.find({ _id: { $in: page.map(row => row.id) } }).sort({ createdAt: -1, _id: -1 }).lean(),
      SuratJalan.find({ _id: { $in: page.flatMap(row => row.deliveries) } }).sort({ createdAt: -1 }).lean(),
      Invoice.find({ _id: { $in: page.flatMap(row => row.invoices) } }).sort({ createdAt: -1 }).lean(),
    ]);
    const relations = indexSalesOrderRelations(suratJalanList, invoiceList);
    return res.json({
      snapshot: index.token,
      totalNominal: index.totalNominal,
      counts: Object.fromEntries(salesOrderWorkflowStatuses.map(status => [status, index.groups[status].length])),
      purchaseOrders: purchaseOrders.map((purchaseOrder) => {
        const key = normalize(purchaseOrder.noPo);
        return sanitizePurchaseOrder(
          purchaseOrder,
          buildSalesOrderWorkflow(
            purchaseOrder,
            relations.suratJalanByNoPo.get(key) || [],
            relations.invoiceByNoPo.get(key) || []
          )
        );
      }),
      suratJalan: suratJalanList.map((row) => sanitizeSuratJalan(row)),
      invoices: invoiceList.map((row) => sanitizeInvoice(row)),
      customerOptions: customers.map((customer) => ({
        id: customer._id,
        nama: customer.nama,
        defaultPaymentTerm: customer.defaultPaymentTerm,
      })),
    });
  } catch (_error) {
    return res.status(500).json({ message: "failed to get sales order dashboard" });
  }
});

module.exports = router;
