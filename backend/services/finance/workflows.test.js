const test = require("node:test");
const assert = require("node:assert/strict");
const models = require("../../models/Finance");
const { Invoice } = require("../../models/Invoice");
const { Pembelian } = require("../../models/Pembelian");
const { Customer } = require("../../models/Customer");
const { Supplier } = require("../../models/Supplier");
const {
  postSource,
  createPayment,
  allocate,
  createCreditNote,
} = require("./business");
const { reverseJournal, createJournal } = require("./ledger");
const { buildReports } = require("./reports");
const { occurrences, distributeAnnual } = require("./planning");
function fixture(t) {
  const collections = Object.fromEntries(
    Object.keys(models).map((key) => [key, []]),
  );
  let counter = 1;
  const match = (row, filter) =>
    Object.entries(filter || {}).every(([key, value]) => {
      const actual = row[key];
      if (value && typeof value === "object" && "$in" in value)
        return value.$in.map(String).includes(String(actual));
      if (value && typeof value === "object" && "$gte" in value)
        return actual >= value.$gte;
      return String(actual) === String(value);
    });
  function query(value) {
    return {
      then(resolve, reject) {
        return Promise.resolve(value).then(resolve, reject);
      },
      lean: async () => value,
    };
  }
  for (const [name, Model] of Object.entries(models)) {
    const rows = collections[name];
    t.mock.method(Model, "exists", async (filter) =>
      rows.some((row) => match(row, filter)),
    );
    t.mock.method(Model, "find", (filter) =>
      query(rows.filter((row) => match(row, filter))),
    );
    t.mock.method(Model, "findById", (id) =>
      query(rows.find((row) => String(row._id) === String(id)) || null),
    );
    t.mock.method(Model, "create", async (input) => {
      const create = (row) => {
        const doc = {
          ...row,
          _id: String(counter++),
          async save() {
            return this;
          },
        };
        rows.push(doc);
        return doc;
      };
      return Array.isArray(input) ? input.map(create) : create(input);
    });
  }
  collections.FinanceAccount.push(
    ...[
      ["bank", "bank"],
      ["ar", "receivable"],
      ["sales", "income"],
      ["vat", "liability"],
      ["ap", "payable"],
      ["cost", "expense"],
      ["inputVat", "asset"],
      ["capital", "equity"],
    ].map(([_id, accountType]) => ({
      _id,
      accountType,
      code: _id,
      name: _id,
      isActive: true,
      isPlaceholder: false,
      currency: "IDR",
    })),
  );
  const invoice = {
    _id: "invoice",
    idCustomer: "customer",
    noInvoice: "INV-1",
    tanggal: "2026-11-01",
    dueDate: "2026-11-30",
    isPaid: false,
    grandTotal: 11100000,
    subtotal: 10000000,
    ppnAmount: 1100000,
  };
  const bill = {
    _id: "bill",
    idSupplier: "supplier",
    noNota: "BILL-1",
    tanggalNota: "2026-11-01",
    tanggalJatuhTempo: "2026-11-30",
    nilaiNota: 11100000,
  };
  t.mock.method(Invoice, "findById", () => query(invoice));
  t.mock.method(Pembelian, "findById", () => query(bill));
  t.mock.method(Customer, "findById", () =>
    query({ _id: "customer", nama: "Customer" }),
  );
  t.mock.method(Supplier, "findById", () =>
    query({ _id: "supplier", namaSupplier: "Supplier" }),
  );
  return { collections, invoice, bill, query };
}
test("service workflow: invoice, partial receipt, advance, later allocation and customer credit note", async (t) => {
  const f = fixture(t),
    c = f.collections;
  const posted = await postSource(
    "receivable",
    "invoice",
    {
      controlAccountId: "ar",
      counterAccountId: "sales",
      taxAccountId: "vat",
      postingDate: "2026-11-01",
    },
    "admin",
  );
  assert.equal(posted.journal.state, "posted");
  await assert.rejects(
    postSource("receivable", "invoice", {}, "admin"),
    /source.duplicate/,
  );
  const receipt = await createPayment(
    {
      kind: "receivable",
      partyId: "customer",
      controlAccountId: "ar",
      bankAccountId: "bank",
      amount: "5000000",
      reference: "RCPT-1",
      description: "partial",
      postingDate: "2026-11-02",
      idempotencyKey: "receipt",
      allocations: [{ openItemId: posted.item._id, amount: "5000000" }],
    },
    "staff",
  );
  assert.equal(receipt.payment.amountMinor, "500000000");
  let r = buildReports(c.FinanceAccount, c.FinanceJournal);
  assert.equal(r.rows.find((a) => a.accountId === "ar").closing, "6100000.00");
  const advance = await createPayment(
    {
      kind: "receivable",
      partyId: "customer",
      controlAccountId: "ar",
      bankAccountId: "bank",
      amount: "1000000",
      reference: "ADV-1",
      description: "advance",
      postingDate: "2026-11-03",
      idempotencyKey: "advance",
    },
    "staff",
  );
  const journalCount = c.FinanceJournal.length;
  await allocate(
    advance.payment._id,
    [{ openItemId: posted.item._id, amount: "1000000" }],
    "2026-11-04",
    "staff",
  );
  assert.equal(c.FinanceJournal.length, journalCount);
  const credit = await createCreditNote(
    {
      openItemId: posted.item._id,
      amount: "1110000",
      taxAmount: "110000",
      reference: "CN-1",
      description: "return",
      postingDate: "2026-11-05",
      idempotencyKey: "credit",
    },
    "admin",
  );
  assert.equal(credit.journal.sourceType, "creditNote");
  r = buildReports(c.FinanceAccount, c.FinanceJournal);
  assert.equal(r.rows.find((a) => a.accountId === "ar").closing, "3990000.00");
  assert.equal(r.profitLoss.income, "9000000.00");
  assert.equal(r.trialBalance.difference, "0.00");
  await assert.rejects(
    createCreditNote(
      {
        openItemId: posted.item._id,
        amount: "5000000",
        taxAmount: "0",
        reference: "bad",
        description: "excess",
        postingDate: "2026-11-06",
        idempotencyKey: "excess",
      },
      "admin",
    ),
    /account.invalid/,
  );
});
test("service workflow: bill, supplier partial payment and purchase credit", async (t) => {
  const f = fixture(t),
    c = f.collections;
  const { item } = await postSource(
    "payable",
    "bill",
    {
      controlAccountId: "ap",
      counterAccountId: "cost",
      taxAccountId: "inputVat",
      taxAmount: "1100000",
      postingDate: "2026-11-01",
    },
    "admin",
  );
  await createPayment(
    {
      kind: "payable",
      partyId: "supplier",
      controlAccountId: "ap",
      bankAccountId: "bank",
      amount: "5000000",
      reference: "PAY-1",
      description: "partial",
      postingDate: "2026-11-02",
      idempotencyKey: "supplier",
      allocations: [{ openItemId: item._id, amount: "5000000" }],
    },
    "staff",
  );
  await createCreditNote(
    {
      openItemId: item._id,
      amount: "1110000",
      taxAmount: "110000",
      reference: "VCN-1",
      description: "return",
      postingDate: "2026-11-03",
      idempotencyKey: "vendor-credit",
    },
    "admin",
  );
  const r = buildReports(c.FinanceAccount, c.FinanceJournal);
  assert.equal(
    r.rows.find((a) => a.accountId === "ap").normalBalance,
    "4990000.00",
  );
  assert.equal(r.profitLoss.expense, "9000000.00");
  assert.equal(r.balanceSheet.difference, "0.00");
});
test("posting into locked periods creates no posted journal; matched bank journal cannot reverse", async (t) => {
  const f = fixture(t),
    c = f.collections;
  const input = {
    postingDate: "2026-11-01",
    reference: "OPEN",
    description: "opening",
    lines: [
      { accountId: "bank", debit: "100", credit: "0" },
      { accountId: "capital", debit: "0", credit: "100" },
    ],
  };
  const original = await createJournal(input, "admin", {
    sourceKey: "opening",
    post: true,
  });
  c.FinanceStatementLine.push({ journalId: original._id });
  await assert.rejects(
    reverseJournal(
      original._id,
      { postingDate: "2026-11-02", reason: "correction" },
      "admin",
    ),
    /bank.matched/,
  );
  c.FinancePeriod.push({ month: "2026-11", isLocked: true });
  await assert.rejects(
    createJournal(input, "admin", { sourceKey: "closed", post: true }),
    /period.locked/,
  );
  assert.equal(
    c.FinanceJournal.filter(
      (j) => j.sourceKey === "closed" && j.state === "posted",
    ).length,
    0,
  );
});
test("annual budgets preserve every cent; monthly schedule clamps month end and remains anchored", () => {
  const parts = distributeAnnual(10001n);
  assert.equal(
    parts.reduce((s, p) => s + p, 0n),
    10001n,
  );
  assert.deepEqual(
    occurrences(
      { startDate: "2026-01-31", endDate: "2026-04-30" },
      "2026-01-01",
      "2026-04-30",
    ),
    ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"],
  );
  assert.deepEqual(
    occurrences(
      { startDate: "2026-01-31", endDate: "2026-04-30" },
      "2026-02-10",
      "2026-02-27",
    ),
    [],
  );
});
test("cash flow reconciles to ledger cash and preserves explicit classifications", async (t) => {
  const f = fixture(t),
    c = f.collections;
  await createJournal(
    {
      postingDate: "2026-10-01",
      reference: "CAP",
      description: "capital",
      cashFlowCategory: "financing",
      lines: [
        { accountId: "bank", debit: "1000", credit: "0" },
        { accountId: "capital", debit: "0", credit: "1000" },
      ],
    },
    "admin",
    { sourceKey: "capital", post: true },
  );
  await createJournal(
    {
      postingDate: "2026-11-01",
      reference: "FEE",
      description: "fee",
      cashFlowCategory: "operating",
      lines: [
        { accountId: "cost", debit: "100", credit: "0" },
        { accountId: "bank", debit: "0", credit: "100" },
      ],
    },
    "admin",
    { sourceKey: "fee", post: true },
  );
  const r = buildReports(
    c.FinanceAccount,
    c.FinanceJournal,
    "2026-11-01",
    "2026-11-30",
  );
  assert.equal(r.cashFlow.opening, "1000.00");
  assert.equal(r.cashFlow.operating, "-100.00");
  assert.equal(r.cashFlow.financing, "0.00");
  assert.equal(r.cashFlow.closing, "900.00");
  assert.equal(r.cashFlow.difference, "0.00");
  await assert.rejects(
    createJournal({ currency: "USD" }, "admin"),
    /account.currency/,
  );
});
