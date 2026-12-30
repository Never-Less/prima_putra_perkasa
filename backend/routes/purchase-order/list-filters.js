const { buildSearchRegex, listIdFilter } = require("../../utils/list-pagination");
const { salesOrderWorkflowStatuses } = require("../../utils/sales-order-workflow");

const text = value => String(value ?? "").trim();
const has = value => text(value) !== "";

function range(min, max, dates = false) {
  const result = {};
  for (const [op, raw] of [["$gte", min], ["$lte", max]]) {
    if (!has(raw)) continue;
    const value = dates ? new Date(text(raw)) : Number(raw);
    if (!Number.isFinite(Number(value))) continue;
    if (dates && op === "$lte") value.setUTCHours(23, 59, 59, 999);
    result[op] = value;
  }
  return Object.keys(result).length ? result : null;
}

function inRange(value, bounds) {
  if (!bounds) return true;
  if (value == null || !Number.isFinite(Number(value))) return false;
  return (bounds.$gte == null || value >= bounds.$gte) && (bounds.$lte == null || value <= bounds.$lte);
}

function orderCriteria(params) {
  const criteria = listIdFilter(params.ids);
  const add = (field, value) => { if (value != null) criteria[field] = value; };
  add("noPo", buildSearchRegex(params.noPo));
  add("tanggalPo", range(params.tanggalPoDari, params.tanggalPoSampai, true));
  add("nominalPo", range(params.nominalPoMin, params.nominalPoMax));
  add("revisionHistory.reason", buildSearchRegex(params.revisionReason));
  if (has(params.revision)) {
    const revision = Number(params.revision);
    criteria.revision = revision === 0 ? { $in: [0, null] } : revision;
  }
  if (has(params.paymentTermType)) {
    criteria["paymentTerm.type"] = params.paymentTermType === "net" ? { $in: ["net", null] } : text(params.paymentTermType);
  }
  if (has(params.netDays)) {
    const days = Number(params.netDays);
    criteria["paymentTerm.netDays"] = days === 30 ? { $in: [30, null] } : days;
    if (!criteria["paymentTerm.type"]) criteria["paymentTerm.type"] = { $in: ["net", "dpNet", null] };
  }
  const item = {};
  for (const field of ["namaBarang", "spesifikasi", "unit"]) {
    if (has(params[field])) item[field] = buildSearchRegex(params[field]);
  }
  for (const field of ["kuantitas", "hargaSatuan", "jumlah"]) {
    const bounds = range(params[field + "Min"], params[field + "Max"]);
    if (bounds) item[field] = bounds;
  }
  // All item conditions must refer to the same line of the order.
  if (Object.keys(item).length) criteria.barang = { $elemMatch: item };
  if (params.workflowStatus === "archived" || has(params.statusReason)) {
    criteria.workflowStatusManual = "archived";
    add("statusReason", buildSearchRegex(params.statusReason));
  }
  return criteria;
}

function validFilters(params) {
  const enums = {
    workflowStatus: salesOrderWorkflowStatuses,
    deliveryStatus: ["notDelivered", "partial", "complete"],
    isPaid: ["true", "false"],
    paymentTermType: ["net", "cashBeforeDelivery", "cashOnDelivery", "dpNet"],
  };
  return Object.entries(enums).every(([key, options]) => !has(params[key]) || options.includes(params[key])) &&
    ["revision", "netDays"].every(key => !has(params[key]) || (Number.isInteger(Number(params[key])) && Number(params[key]) >= 0));
}

function workflowFilter(params) {
  const sj = buildSearchRegex(params.noSuratJalan);
  const sjDates = range(params.tanggalSuratJalanDari, params.tanggalSuratJalanSampai, true);
  const invoice = buildSearchRegex(params.noInvoice);
  const invoiceDates = range(params.tanggalInvoiceDari, params.tanggalInvoiceSampai, true);
  const needsInvoice = invoice || invoiceDates || has(params.isPaid);
  const status = params.workflowStatus;
  if ((!status || status === "archived") && !params.deliveryStatus && !sj && !sjDates && !needsInvoice) return null;
  return (workflow, legacyInvoice) => {
    if (status && workflow.status !== status) return false;
    if (params.deliveryStatus && workflow.deliveryStatus !== params.deliveryStatus) return false;
    if ((sj || sjDates) && !workflow.suratJalan.some(row =>
      (!sj || sj.test(row.noSuratJalan || "")) && inRange(row.tanggal && new Date(row.tanggal), sjDates)
    )) return false;
    if (!needsInvoice) return true;
    const invoices = workflow.invoices.length ? workflow.invoices : [legacyInvoice];
    return invoices.some(row => row && (!invoice || invoice.test(row.noInvoice || "")) &&
      inRange(row.tanggal && new Date(row.tanggal), invoiceDates) &&
      (!has(params.isPaid) || String(row.isPaid) === params.isPaid));
  };
}

module.exports = { orderCriteria, validFilters, workflowFilter };
