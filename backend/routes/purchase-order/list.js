const express = require("express");
const { Customer } = require("../../models/Customer");
const { Invoice } = require("../../models/Invoice");
const { PurchaseOrder } = require("../../models/PurchaseOrder");
const { SuratJalan } = require("../../models/SuratJalan");
const { sanitizePurchaseOrder } = require("./sanitize-purchase-order");
const { buildSalesOrderWorkflow, indexSalesOrderRelations } = require("../../utils/sales-order-workflow");
const { buildPaginationMeta, buildSearchRegex, parsePositiveInt } = require("../../utils/list-pagination");
const { orderCriteria, validFilters, workflowFilter } = require("./list-filters");

const router = express.Router();

async function loadWorkflows(orders) {
  const numbers = orders.map(row => row.noPo).filter(Boolean);
  const invoiceIds = orders.map(row => row.noInvoice).filter(Boolean);
  const [deliveries, invoices] = orders.length ? await Promise.all([
    SuratJalan.find({ noPo: { $in: numbers } }, "noPo noSuratJalan barang updatedAt tanggal").lean(),
    Invoice.find({ $or: [
      { noPoList: { $in: numbers } }, { noPo: { $in: numbers } },
      { "barang.sources.noPo": { $in: numbers } }, { "barang.noPoManual": { $in: numbers } },
      { _id: { $in: invoiceIds } },
    ] }, "noPo noPoList noInvoice tanggal noSuratJalan barang subtotal grandTotal ppnAmount isPaid updatedAt").lean(),
  ]) : [[], []];
  const relations = indexSalesOrderRelations(deliveries, invoices);
  const byId = new Map(invoices.map(row => [String(row._id), row]));
  return order => {
    const key = String(order.noPo || "").trim().toLowerCase().replace(/\s+/g, " ");
    const workflow = buildSalesOrderWorkflow(order, relations.suratJalanByNoPo.get(key) || [],
      relations.invoiceByNoPo.get(key) || [], { includeItems: true });
    const legacy = byId.get(String(order.noInvoice));
    return { workflow, legacy: { noInvoice: legacy?.noInvoice, tanggal: order.tanggalInvoice, isPaid: legacy?.isPaid } };
  };
}

router.get("/", async (req, res) => {
  try {
    const params = req.query;
    if (!validFilters(params)) return res.status(400).json({ message: "Invalid sales order filter" });
    const query = orderCriteria(params);
    const customer = buildSearchRegex(params.namaCustomer);
    if (customer) {
      const customers = await Customer.find({ nama: customer }, "_id").lean();
      query.namaCustomer = { $in: customers.map(row => row._id) };
    }
    const match = workflowFilter(params);
    const paged = params.page !== undefined || params.limit !== undefined;
    const page = parsePositiveInt(params.page, 1);
    const limit = parsePositiveInt(params.limit, 10);
    const paging = total => buildPaginationMeta(total, paged ? page : 1, paged ? limit : Math.max(total, 1));
    const sort = { createdAt: -1, _id: -1 };
    const findOrders = () => PurchaseOrder.find(query, "-revisionHistory.snapshot").sort(sort);
    let pagination;
    let orders;
    let resolve;
    if (match) {
      // Match computed states before pagination, using the same workflow as the displayed badge.
      const candidates = await findOrders().lean();
      resolve = await loadWorkflows(candidates);
      const matches = candidates.filter(order => {
        const { workflow, legacy } = resolve(order);
        return match(workflow, legacy);
      });
      pagination = paging(matches.length);
      const start = (pagination.page - 1) * pagination.limit;
      orders = matches.slice(start, start + pagination.limit);
    } else {
      pagination = paging(await PurchaseOrder.countDocuments(query));
      const cursor = findOrders();
      if (paged) cursor.skip((pagination.page - 1) * pagination.limit).limit(pagination.limit);
      orders = await cursor.lean();
      resolve = await loadWorkflows(orders);
    }
    return res.json({
      purchaseOrders: orders.map(order => sanitizePurchaseOrder(order, resolve(order).workflow)),
      pagination, summary: { totalRows: pagination.totalItems },
    });
  } catch (_error) {
    return res.status(500).json({ message: "failed to get purchase orders" });
  }
});

module.exports = router;
