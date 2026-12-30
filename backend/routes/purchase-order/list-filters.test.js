const test = require("node:test");
const assert = require("node:assert/strict");
const { orderCriteria, validFilters, workflowFilter } = require("./list-filters");
const { buildSalesOrderWorkflow, buildSalesOrderWorkflowFingerprint, salesOrderWorkflowStatuses } =
  require("../../utils/sales-order-workflow");

test("SO process filter follows the displayed manual status and archive override", () => {
  for (const status of salesOrderWorkflowStatuses) {
    const order = { noPo: "SO-001", workflowStatusManual: status, statusReason: "duplicate" };
    order.workflowStatusManualFingerprint = buildSalesOrderWorkflowFingerprint(order);
    const workflow = buildSalesOrderWorkflow(order);
    assert.equal(workflow.status, status);
    for (const expected of salesOrderWorkflowStatuses) {
      const params = { workflowStatus: expected };
      assert.ok(validFilters(params));
      const match = workflowFilter(params);
      assert.equal(match ? match(workflow) : orderCriteria(params).workflowStatusManual === status, expected === status);
    }
    order.nominalPo = 1500;
    const updated = buildSalesOrderWorkflow(order);
    assert.equal(updated.status, status === "archived" ? "archived" : "toDeliver");
  }
  assert.equal(validFilters({ workflowStatus: "unknown" }), false);
});

test("linked document number, date and payment must match one document", () => {
  const workflow = {
    suratJalan: [{ noSuratJalan: "SJ-1", tanggal: "2026-12-01" }, { noSuratJalan: "SJ-2", tanggal: "2026-12-03" }],
    invoices: [{ noInvoice: "INV-1", tanggal: "2026-12-01", isPaid: true },
      { noInvoice: "INV-2", tanggal: "2026-12-03T23:59:59.999Z", isPaid: false }],
  };
  assert.ok(workflowFilter({ noInvoice: "inv-2", tanggalInvoiceSampai: "2026-12-03", isPaid: "false" })(workflow));
  assert.ok(!workflowFilter({ noInvoice: "INV-1", isPaid: "false" })(workflow));
  assert.ok(!workflowFilter({ noSuratJalan: "SJ-1", tanggalSuratJalanDari: "2026-12-02" })(workflow));
  assert.ok(!workflowFilter({ noInvoice: "OLD" })(workflow, { noInvoice: "OLD" }));
  assert.ok(workflowFilter({ noInvoice: "OLD" })({ invoices: [] }, { noInvoice: "OLD" }));
  assert.ok(!workflowFilter({ isPaid: "false" })({ invoices: [] }, {}));
});

test("filters on item details share one line and support zero prices", () => {
  const query = orderCriteria({ namaBarang: "Nut", spesifikasi: "M.6", hargaSatuanMin: "0", kuantitasMax: "10" });
  assert.deepEqual(query.barang.$elemMatch, {
    namaBarang: /Nut/i, spesifikasi: /M\.6/i, hargaSatuan: { $gte: 0 }, kuantitas: { $lte: 10 },
  });
  assert.equal(workflowFilter({ noPo: "SO" }), null);
  assert.deepEqual(orderCriteria({ statusReason: "duplicate" }), {
    workflowStatusManual: "archived", statusReason: /duplicate/i,
  });
});
