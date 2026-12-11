const test = require("node:test");
const assert = require("node:assert/strict");
const { minor, decimal, taxAmount } = require("./money");
const { validateLines, date, canFinance, jakartaDay } = require("./rules");
const {
  invoiceLines,
  available,
  validateAllocation,
  sourceMoney,
} = require("./business");
const { buildReports, register } = require("./reports");
const { parseStatement, matchLine, reconciliationSummary } = require("./bank");
const models = require("../../models/Finance");
const ledger = require("./ledger");
test("manual journal cannot debit and credit only the same account", () => {
  const account = { _id: "bank", isActive: true, currency: "IDR" };
  assert.throws(
    () =>
      validateLines(
        [
          { accountId: "bank", debit: "10", credit: "0" },
          { accountId: "bank", debit: "0", credit: "10" },
        ],
        [account],
      ),
    /journal.accounts/,
  );
});
test("Mongoose journal validation independently rejects unbalanced, one-account and one-split writes", () => {
  const mongoose = require("mongoose");
  const a = new mongoose.Types.ObjectId(),
    b = new mongoose.Types.ObjectId();
  const make = (lines) =>
    new models.FinanceJournal({
      reference: "TEST",
      description: "validation",
      postingDate: "2026-11-27",
      documentDate: "2026-11-27",
      sourceType: "manual",
      sourceKey: "test",
      createdBy: new mongoose.Types.ObjectId(),
      lines,
    });
  const debit = { accountId: a, debitMinor: "1000", creditMinor: "0" };
  const credit = { accountId: b, debitMinor: "0", creditMinor: "1000" };
  assert.equal(make([debit, credit]).validateSync(), undefined);
  for (const lines of [
    [debit],
    [debit, { ...credit, creditMinor: "999" }],
    [debit, { ...credit, accountId: a }],
  ])
    assert.ok(make(lines).validateSync()?.errors.lines);
});
const accounts = [
  ["bank", "bank"],
  ["ar", "receivable"],
  ["sales", "income"],
  ["vat", "liability"],
  ["ap", "payable"],
  ["expense", "expense"],
  ["inputVat", "asset"],
  ["capital", "equity"],
  ["cash", "cash"],
].map(([id, accountType], i) => ({
  _id: id,
  code: String(i),
  name: id,
  accountType,
  isActive: true,
  isPlaceholder: false,
  currency: "IDR",
}));
const normalized = (lines) => validateLines(lines, accounts);
const journal = (id, lines, at = "2026-11-01", state = "posted") => ({
  _id: id,
  postingDate: at,
  state,
  lines: normalized(lines),
});
const invoice = invoiceLines(
  { total: 1110000000n, subtotal: 1000000000n, tax: 110000000n },
  "ar",
  "sales",
  "vat",
);
const payment = [
  { accountId: "bank", debit: "5000000", credit: "0" },
  { accountId: "ar", debit: "0", credit: "5000000" },
];

test("exact decimal precision: large values, 0.1 + 0.2, invalid precision and negatives", () => {
  assert.equal(decimal(minor("0.10") + minor("0.20")), "0.30");
  assert.equal(
    decimal(minor("12345678901234567890.99")),
    "12345678901234567890.99",
  );
  for (const value of ["-1", "1.001", "1e3", "NaN", 1, "1,000"])
    assert.throws(() => minor(value), /money.invalid/);
  assert.throws(() => sourceMoney(0.1 + 0.2), /money.invalid/);
});
test("balanced splits accepted, unbalanced and one-sided lines rejected", () => {
  assert.equal(normalized(invoice).length, 3);
  assert.throws(
    () =>
      normalized([
        { accountId: "ar", debit: "2", credit: "0" },
        { accountId: "sales", debit: "0", credit: "1" },
      ]),
    /journal.unbalanced/,
  );
  assert.throws(
    () =>
      normalized([
        { accountId: "ar", debit: "1", credit: "1" },
        { accountId: "sales", debit: "1", credit: "0" },
      ]),
    /journal.direction/,
  );
  assert.throws(() => normalized([invoice[0]]), /journal.lines/);
});
test("invalid, inactive, placeholder and foreign currency accounts rejected", () => {
  for (const replacement of [
    { isActive: false },
    { isPlaceholder: true },
    { currency: "USD" },
  ]) {
    assert.throws(
      () =>
        validateLines(
          invoice,
          accounts.map((a) => (a._id === "ar" ? { ...a, ...replacement } : a)),
        ),
      /account.invalid/,
    );
  }
  assert.throws(
    () =>
      normalized(
        invoice.map((l, i) => (i === 0 ? { ...l, accountId: "missing" } : l)),
      ),
    /account.invalid/,
  );
});
test("sales invoice: AR 11.1m, revenue 10m, output VAT 1.1m", () => {
  const r = buildReports(accounts, [journal("invoice", invoice)]);
  assert.equal(r.rows.find((a) => a.accountId === "ar").closing, "11100000.00");
  assert.equal(r.profitLoss.income, "10000000.00");
  assert.equal(
    r.rows.find((a) => a.accountId === "vat").closing,
    "-1100000.00",
  );
});
test("customer partial payment leaves 6.1m AR in ledger and allocation", () => {
  const r = buildReports(accounts, [
    journal("invoice", invoice),
    journal("payment", payment),
  ]);
  assert.equal(r.rows.find((a) => a.accountId === "ar").closing, "6100000.00");
  assert.equal(
    decimal(available("1110000000", [{ amountMinor: "500000000" }])),
    "6100000.00",
  );
});
test("advance and subsequent allocations consume credit without another journal", () => {
  const p = {
    partyId: "customer",
    controlAccountId: "ar",
    kind: "receivable",
    amountMinor: "500000000",
  };
  const item = { ...p, amountMinor: "1110000000" };
  validateAllocation(p, item, 200000000n, 0n, 0n);
  validateAllocation(p, item, 300000000n, 200000000n, 200000000n);
  assert.equal(
    available(p.amountMinor, [
      { amountMinor: "200000000" },
      { amountMinor: "300000000" },
    ]),
    0n,
  );
  assert.throws(
    () => validateAllocation(p, item, 1n, 500000000n, 500000000n),
    /allocation.excess/,
  );
  assert.throws(
    () => validateAllocation(p, { ...item, partyId: "another" }, 1n, 0n, 0n),
    /allocation.party/,
  );
});
test("supplier bill creates payable and input tax, supplier partial payment reduces AP", () => {
  const bill = invoiceLines(
    { total: 111000n, subtotal: 100000n, tax: 11000n },
    "ap",
    "expense",
    "inputVat",
  ).map((l) => ({ ...l, debit: l.credit, credit: l.debit }));
  const paid = [
    { accountId: "ap", debit: "500", credit: "0" },
    { accountId: "bank", debit: "0", credit: "500" },
  ];
  const r = buildReports(accounts, [
    journal("bill", bill),
    journal("paid", paid),
  ]);
  assert.equal(
    r.rows.find((a) => a.accountId === "ap").normalBalance,
    "610.00",
  );
  assert.equal(r.profitLoss.expense, "1000.00");
});
test("credit note direction and reversal retain source history and cancel balances", () => {
  const reversal = invoice.map((l) => ({
    ...l,
    debit: l.credit,
    credit: l.debit,
  }));
  const r = buildReports(accounts, [
    journal("original", invoice, "2026-11-01", "reversed"),
    journal("reverse", reversal, "2026-11-02"),
  ]);
  assert.equal(r.profitLoss.income, "0.00");
  assert.equal(r.balanceSheet.assets, "0.00");
  assert.equal(r.balanceSheet.difference, "0.00");
});
test("bank transfer moves the correct accounts without affecting income", () => {
  const r = buildReports(accounts, [
    journal("transfer", [
      { accountId: "cash", debit: "1000", credit: "0" },
      { accountId: "bank", debit: "0", credit: "1000" },
    ]),
  ]);
  assert.equal(r.rows.find((a) => a.accountId === "cash").closing, "1000.00");
  assert.equal(r.rows.find((a) => a.accountId === "bank").closing, "-1000.00");
  assert.equal(r.profitLoss.profit, "0.00");
  assert.equal(r.cashFlow.netChange, "0.00");
});
test("bank import: quoted CSV, duplicate prevention, unmatched transactions and balance differences", () => {
  const rows = parseStatement(
    'date,reference,description,amount\n2026-11-01,A,"Fee, bank",-10.00\n2026-11-02,B,"Customer ""PPP""",20.00',
    "bank",
  );
  assert.equal(rows[0].signedMinor, "-1000");
  assert.equal(rows[1].description, 'Customer "PPP"');
  assert.throws(
    () =>
      parseStatement(
        "date,reference,description,amount\n2026-11-01,A,x,1\n2026-11-01,A,x,1",
        "bank",
      ),
    /source.duplicate/,
  );
  const result = reconciliationSummary(
    { openingMinor: "0", closingMinor: "1000" },
    rows,
    1000n,
  );
  assert.equal(result.unmatched, 2);
  assert.equal(result.canReconcile, false);
  assert.equal(
    reconciliationSummary(
      { openingMinor: "0", closingMinor: "1000" },
      rows.map((l) => ({ ...l, journalId: "j" })),
      1000n,
    ).canReconcile,
    true,
  );
  matchLine(
    { accountId: "bank", signedMinor: "500000000" },
    journal("j", payment),
    0,
  );
  assert.throws(
    () =>
      matchLine(
        { accountId: "cash", signedMinor: "500000000" },
        journal("j", payment),
        0,
      ),
    /bank.match/,
  );
});
test("balance sheet, P&L, trial balance and opening/closing register reconcile", () => {
  const funding = [
    { accountId: "bank", debit: "2000", credit: "0" },
    { accountId: "capital", debit: "0", credit: "2000" },
  ];
  const journals = [
    journal("opening", funding, "2026-10-01"),
    journal("invoice", invoice),
    journal("payment", payment, "2026-11-02"),
    journal("draft", funding, "2026-11-03", "draft"),
  ];
  const r = buildReports(accounts, journals, "2026-11-01", "2026-11-30");
  assert.equal(r.trialBalance.difference, "0.00");
  assert.equal(r.balanceSheet.difference, "0.00");
  assert.equal(r.balanceSheet.equity, "2000.00");
  const reg = register(journals, "bank", "2026-11-01", "2026-11-30");
  assert.equal(reg.opening, "2000.00");
  assert.equal(reg.closing, "5002000.00");
  assert.equal(reg.rows.length, 1);
  const next = buildReports(accounts, journals, "2026-12-01", "2026-12-31");
  assert.equal(next.profitLoss.profit, "0.00");
  assert.equal(next.balanceSheet.retainedEarnings, "10000000.00");
  assert.equal(next.balanceSheet.difference, "0.00");
});
test("duplicate source posting rejected before writing a journal", async (t) => {
  t.mock.method(models.FinanceJournal, "exists", async () => true);
  await assert.rejects(
    ledger.createJournal({}, "actor", { sourceKey: "invoice:id" }),
    /source.duplicate/,
  );
});
test("closed periods reject posting and strict calendar validation", async (t) => {
  t.mock.method(models.FinancePeriod, "exists", async () => true);
  await assert.rejects(ledger.openPeriod("2026-11-01"), /period.locked/);
  assert.throws(() => date("2026-02-30"), /date.invalid/);
  assert.equal(jakartaDay("2026-12-31T17:00:00.000Z"), "2027-01-01");
  assert.equal(jakartaDay("2026-11-01"), "2026-11-01");
});
test("posted journals cannot be reposted; reversal only from allowed source types", async (t) => {
  t.mock.method(models.FinanceJournal, "findById", async () => ({
    state: "posted",
    sourceType: "invoice",
  }));
  await assert.rejects(ledger.postJournal("id", "actor"), /journal.immutable/);
  await assert.rejects(
    ledger.reverseJournal("id", { reason: "correction" }, "actor"),
    /reversal.business/,
  );
});
test("unauthorized journal modification and report access denied", () => {
  assert.equal(canFinance({ role: "staff" }, null, "read"), false);
  assert.equal(
    canFinance({ role: "staff" }, { financeRole: "viewer" }, "write"),
    false,
  );
  assert.equal(
    canFinance({ role: "staff" }, { financeRole: "staff" }, "admin"),
    false,
  );
  assert.equal(
    canFinance({ role: "staff" }, { financeRole: "staff" }, "write"),
    true,
  );
  assert.equal(canFinance({ role: "admin" }, null, "admin"), true);
});
test("configurable tax base, rate, inclusive and rounding (illustration, not a legal default)", () => {
  const config = {
    rate: "12",
    baseNumerator: "11",
    baseDenominator: "12",
    inclusive: false,
    rounding: "halfUp",
  };
  assert.equal(decimal(taxAmount("10000000", config)), "1100000.00");
  assert.equal(
    decimal(taxAmount("11100000", { ...config, inclusive: true })),
    "1100000.00",
  );
  assert.equal(
    taxAmount("0.05", {
      ...config,
      rate: "10",
      baseNumerator: "1",
      baseDenominator: "1",
    }),
    1n,
  );
  assert.equal(
    taxAmount("0.05", {
      ...config,
      rate: "10",
      baseNumerator: "1",
      baseDenominator: "1",
      rounding: "down",
    }),
    0n,
  );
  assert.throws(
    () => taxAmount("100", { ...config, baseDenominator: "0" }),
    /tax.invalid/,
  );
});
