const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./flow-fixture");
const { recordTransaction, editTransaction, duplicateTransaction, archiveTransaction } = require("./transactions");
const { createPayment, available, postSource, unpostSource, allocate } = require("./business");
const { Invoice } = require("../../models/Invoice");
const { occurrences } = require("./planning");
const { partyStatement } = require("./party-statement");
const { replacePaymentAllocations, cancelPayment, assignJournalAsPayment } = require("./payment-corrections");
const { allocationNet, maxAllocationBalance } = require("./allocations");
const { buildReports } = require("./reports");
const { reconciliationSummary } = require("./bank");
const { saveSelections, markReconciled, reopenStatement, clearSplit, recordUnmatchedLine, discardStatement } = require("./reconciliation");
const line = (accountId, debit, credit) => ({ accountId, debit, credit });
const input = (id = "entry") => ({ postingDate: "2026-12-01", reference: "", description: "", idempotencyKey: id,
  lines: [line("bank", "100.00", "0"), line("capital", "0", "100.00")] });
const reports = (f, to = "9999-12-31") => buildReports(f.data.FinanceAccount, f.data.FinanceJournal, "0000-01-01", to);
const balance = (f, account, to) => reports(f, to).rows.find((row) => row.accountId === account).closing;
function invoice(f, id, amount = "10000") {
  const journal = f.add("FinanceJournal", { _id: id + "-journal", state: "posted", sourceType: "invoice", postingDate: "2026-12-01",
    lines: [{ accountId: "ar", debitMinor: amount, creditMinor: "0" }, { accountId: "sales", debitMinor: "0", creditMinor: amount }] });
  return f.add("FinanceOpenItem", { _id: id, kind: "receivable", partyId: "customer", controlAccountId: "ar", amountMinor: amount,
    documentDate: "2026-12-01", postingDate: "2026-12-01", dueDate: "2026-12-31", journalId: journal._id });
}
test("GnuCash transaction: save records both accounts immediately; edit replaces all splits; duplicate is independent; delete/restore changes both balances", async (t) => {
  const f = fixture(t);
  const journal = await recordTransaction(input(), "staff");
  assert.equal(journal.state, "posted");
  assert.equal(balance(f, "bank"), "100.00");
  const edit = { ...input(), revision: 0, lines: [line("bank", "80", "0"), line("cost", "20", "0"), line("capital", "0", "100")] };
  await editTransaction(journal._id, edit, "staff");
  assert.equal(balance(f, "bank"), "80.00");
  assert.equal(balance(f, "cost"), "20.00");
  assert.equal(reports(f).trialBalance.difference, "0.00");
  await assert.rejects(editTransaction(journal._id, edit, "staff"), /journal.stale/);
  const copy = await duplicateTransaction(journal._id, { postingDate: "2026-12-02", reference: "COPY", idempotencyKey: "copy" }, "staff");
  assert.notEqual(copy._id, journal._id);
  assert.equal(copy.state, "posted");
  assert.equal(balance(f, "bank"), "160.00");
  await archiveTransaction(journal._id, { revision: 1, reason: "Duplicate" }, "staff", false);
  assert.equal(balance(f, "bank"), "80.00");
  await archiveTransaction(journal._id, { revision: 2, reason: "Restore" }, "staff", false, true);
  assert.equal(balance(f, "bank"), "160.00");
  assert.equal(f.data.FinanceAudit.filter((event) => event.action === "transaction.edit").length, 1);
});
test("invoice unpost blocks allocated documents; after releasing payment it removes posting, refreshes source on repost and reuses the same open item", async (t) => {
  const f = fixture(t);
  const source = { _id: "source", noInvoice: "INV-1", tanggal: "2026-12-01", dueDate: "2026-12-31", idCustomer: "customer", isPaid: false, subtotal: 100, ppnAmount: 0, grandTotal: 100 };
  t.mock.method(Invoice, "findById", () => ({ lean: async () => ({ ...source }) }));
  const posting = { postingDate: "2026-12-01", controlAccountId: "ar", counterAccountId: "sales" };
  const original = await postSource("receivable", "source", posting, "admin");
  assert.equal(balance(f, "ar"), "100.00");
  const receipt = await createPayment({ kind: "receivable", partyId: "customer", bankAccountId: "bank", controlAccountId: "ar", amount: "40", postingDate: "2026-12-02", reference: "R-1", description: "Receipt", idempotencyKey: "receipt", allocations: [{ openItemId: String(original.item._id), amount: "40" }] }, "admin");
  await assert.rejects(unpostSource(original.journal._id, { revision: 0, reason: "Correction" }, "admin"), /source.allocated/);
  await replacePaymentAllocations(receipt.payment._id, { revision: receipt.payment.revision, allocationDate: "2026-12-03", reason: "Release before correcting invoice", allocations: [] }, "admin");
  await unpostSource(original.journal._id, { revision: 0, reason: "Correction" }, "admin");
  assert.equal(original.item.state, "unposted");
  assert.equal(balance(f, "ar"), "-40.00");
  source.subtotal = 120; source.grandTotal = 120;
  const repost = await postSource("receivable", "source", { ...posting, repost: true }, "admin");
  assert.equal(repost.journal._id, original.journal._id);
  assert.equal(repost.item._id, original.item._id);
  assert.equal(repost.item.state, "active");
  assert.equal(repost.item.amountMinor, "12000");
  await allocate(receipt.payment._id, [{ openItemId: String(original.item._id), amount: "40" }], "2026-12-03", "admin");
  assert.equal(f.data.FinanceAllocation.length, 1);
  assert.equal(allocationNet(f.data.FinanceAllocation[0]), 4000n);
  assert.equal(balance(f, "ar"), "80.00");
  assert.equal(balance(f, "bank"), "40.00");
  assert.equal(reports(f).trialBalance.difference, "0.00");
});
test("transaction editing protects ownership, closed periods, linked payments and bank matching before changing any split", async (t) => {
  const f = fixture(t), journal = await recordTransaction(input(), "owner");
  await assert.rejects(editTransaction(journal._id, { ...input(), revision: 0 }, "other"), /access.denied/);
  const period = f.add("FinancePeriod", { month: "2026-12", isLocked: true });
  await assert.rejects(editTransaction(journal._id, { ...input(), revision: 0 }, "owner"), /period.locked/);
  period.isLocked = false;
  f.add("FinanceStatementLine", { journalId: journal._id });
  await assert.rejects(editTransaction(journal._id, { ...input(), revision: 0 }, "owner"), /journal.linked/);
  assert.equal(balance(f, "bank"), "100.00");
});
test("payment: reallocate across invoices without another cash journal; cutoff retains original allocation; cancel restores invoices and reverses cash", async (t) => {
  const f = fixture(t), a = invoice(f, "a"), b = invoice(f, "b");
  const { payment } = await createPayment({
    kind: "receivable", partyId: "customer", controlAccountId: "ar", bankAccountId: "bank", amount: "50",
    postingDate: "2026-12-02", reference: "RCPT", description: "Receipt", idempotencyKey: "receipt",
    allocations: [{ openItemId: a._id, amount: "25" }, { openItemId: b._id, amount: "25" }],
  }, "admin");
  assert.equal(balance(f, "bank"), "50.00");
  const journalCount = f.data.FinanceJournal.length;
  await replacePaymentAllocations(payment._id, { revision: payment.revision, allocationDate: "2026-12-10", reason: "Correct invoice",
    allocations: [{ openItemId: a._id, amount: "50" }] }, "admin");
  const aRows = f.data.FinanceAllocation.filter((row) => row.openItemId === a._id);
  assert.equal(available(a.amountMinor, aRows, "2026-12-09"), 7500n);
  assert.equal(available(a.amountMinor, aRows, "2026-12-10"), 5000n);
  assert.equal(f.data.FinanceJournal.length, journalCount);
  assert.equal(balance(f, "bank"), "50.00");
  const latest = payment.revision;
  await assert.rejects(replacePaymentAllocations(payment._id, { revision: latest - 1, allocationDate: "2026-12-10", reason: "Stale", allocations: [] }, "admin"), /journal.stale/);
  await cancelPayment(payment._id, { revision: latest, postingDate: "2026-12-11", reason: "Payment canceled" }, "admin");
  assert.equal(balance(f, "bank", "2026-12-10"), "50.00");
  assert.equal(balance(f, "bank", "2026-12-11"), "0.00");
  assert.equal(balance(f, "ar"), "200.00");
  assert.equal(available(a.amountMinor, aRows), 10000n);
  assert.equal(allocationNet(aRows[0], "2026-12-10"), 5000n);
  assert.equal(payment.canceledOn, "2026-12-11");
});
test("backdated allocation cannot consume credit that only becomes available after a future correction", () => {
  const records = [{ allocationDate: "2026-12-01", amountMinor: "10000", adjustments: [{ effectiveDate: "2026-12-10", amountMinor: "-10000" }] }];
  assert.equal(maxAllocationBalance(records, "2026-12-03"), 10000n);
  assert.equal(maxAllocationBalance(records, "2026-12-11"), 0n);
});
test("Assign as payment reuses the bank journal, changes only counter posting and creates invoice allocation without duplicate bank movement", async (t) => {
  const f = fixture(t), item = invoice(f, "a");
  const journal = await recordTransaction({ ...input("imported"), lines: [line("cost", "0", "50"), line("bank", "50", "0")] }, "admin");
  journal.lines[1].reconcileState = "c";
  const matched = f.add("FinanceStatementLine", { journalId: journal._id, lineIndex: 1, accountId: "bank" });
  const count = f.data.FinanceJournal.length;
  const { payment } = await assignJournalAsPayment(journal._id, {
    revision: 0, kind: "receivable", partyId: "customer", controlAccountId: "ar", bankAccountId: "bank",
    reason: "Customer receipt", allocations: [{ openItemId: item._id, amount: "25" }],
  }, "admin");
  assert.equal(f.data.FinanceJournal.length, count);
  assert.equal(balance(f, "bank"), "50.00");
  assert.equal(balance(f, "ar"), "50.00");
  assert.equal(balance(f, "cost"), "0.00");
  assert.equal(journal.lines[matched.lineIndex].accountId, "bank");
  assert.equal(journal.lines[matched.lineIndex].reconcileState, "c");
  assert.equal(available(payment.amountMinor, f.data.FinanceAllocation), 2500n);
  await assert.rejects(assignJournalAsPayment(journal._id, { revision: 1, kind: "receivable" }, "admin"), /payment.assign/);
});
test("reconciliation accepts an outstanding book withdrawal; selected balance equals statement even when ledger differs; reopening resets only latest reconciliation", async (t) => {
  const f = fixture(t);
  const deposit = await recordTransaction(input("deposit"), "admin");
  await recordTransaction({ ...input("uncleared-check"), lines: [line("bank", "0", "30"), line("cost", "30", "0")] }, "admin");
  const statement = f.add("FinanceStatement", { _id: "s", accountId: "bank", mode: "manual", state: "draft", from: "2026-12-01", to: "2026-12-03", openingMinor: "0", closingMinor: "10000" });
  await saveSelections("s", [{ journalId: deposit._id, lineIndex: 0 }], "admin");
  const rows = f.data.FinanceStatementLine;
  const summary = reconciliationSummary(statement, rows, 7000n);
  assert.equal(summary.canReconcile, true);
  assert.equal(summary.ledgerDifference, "-3000");
  assert.equal(summary.reconciliationDifference, "0");
  assert.equal(summary.outstandingBalance, "-3000");
  await markReconciled(statement, rows, "y"); statement.state = "reconciled";
  assert.equal(deposit.lines[0].reconcileState, "y");
  await assert.rejects(clearSplit(deposit._id, 0, "n", "admin"), /bank.matched/);
  const later = f.add("FinanceStatement", { _id: "later", accountId: "bank", state: "reconciled", to: "2026-12-31" });
  await assert.rejects(reopenStatement("s", "Recheck", "admin"), /bank.reopenOrder/);
  later.state = "draft";
  await reopenStatement("s", "Recheck", "admin");
  assert.equal(statement.state, "draft");
  assert.equal(deposit.lines[0].reconcileState, "c");
  assert.equal(balance(f, "bank"), "70.00");
});
test("unmatched bank import creates and matches exactly one double entry using the imported amount", async (t) => {
  const f = fixture(t);
  f.add("FinanceStatement", { _id: "s", mode: "imported", state: "draft", accountId: "bank" });
  const row = f.add("FinanceStatementLine", { _id: "line", statementId: "s", accountId: "bank", signedMinor: "-12550", date: "2026-12-03", reference: "BANK-1", description: "Bank fee" });
  const journal = await recordUnmatchedLine("line", { transferAccountId: "cost" }, "staff");
  assert.equal(balance(f, "bank"), "-125.50");
  assert.equal(balance(f, "cost"), "125.50");
  assert.equal(String(row.journalId), String(journal._id));
  await assert.rejects(recordUnmatchedLine("line", { transferAccountId: "cost" }, "staff"), /bank.match/);
  assert.equal(f.data.FinanceJournal.length, 1);
});
test("recurrence remains anchored for weekly intervals, month-end gaps and leap-year annual dates", () => {
  assert.deepEqual(occurrences({ startDate: "2026-12-01", endDate: "2027-12-31", frequency: "weekly", interval: 2 }, "2026-12-10", "2027-01-01"), ["2026-12-15", "2026-12-29"]);
  assert.deepEqual(occurrences({ startDate: "2026-01-31", endDate: "2026-12-31", frequency: "monthly", interval: 2 }, "2026-02-01", "2026-07-31"), ["2026-03-31", "2026-05-31", "2026-07-31"]);
  assert.deepEqual(occurrences({ startDate: "2024-02-29", endDate: "2028-12-31", frequency: "yearly", interval: 1 }, "2025-01-01", "2028-12-31"), ["2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"]);
  assert.throws(() => occurrences({ startDate: "2026-01-01", endDate: "2026-12-31", frequency: "daily", interval: 0 }, "2026-01-01", "2026-01-01"), /input.invalid/);
});
test("cleared metadata survives description-only revisions; discarding a draft statement releases matches while retaining ledger and audit", async (t) => {
  const f = fixture(t), journal = await recordTransaction(input(), "staff");
  await clearSplit(journal._id, 0, "c", "staff");
  await editTransaction(journal._id, { ...input(), revision: 1, description: "New description" }, "staff");
  assert.equal(journal.lines[0].reconcileState, "c");
  f.add("FinanceStatement", { _id: "statement", accountId: "bank", mode: "manual", state: "draft", to: "2026-12-03" });
  await saveSelections("statement", [{ journalId: journal._id, lineIndex: 0 }], "staff");
  await discardStatement("statement", "Wrong statement date", "staff");
  assert.equal(f.data.FinanceStatement.length, 0);
  assert.equal(f.data.FinanceStatementLine.length, 0);
  assert.equal(f.data.FinanceJournal.length, 1);
  assert.equal(balance(f, "bank"), "100.00");
  const event = f.data.FinanceAudit.find((row) => row.action === "bank.discard");
  assert.equal(event.details.lines.length, 1);
  assert.equal(event.details.reason, "Wrong statement date");
});
test("party statement derives opening, receipts and cancellation from ledger dates, independently of allocation changes", async (t) => {
  const f = fixture(t), item = invoice(f, "inv");
  const { payment } = await createPayment({ kind: "receivable", partyId: "customer", bankAccountId: "bank", controlAccountId: "ar", amount: "40", postingDate: "2026-12-02", reference: "R", description: "Receipt", idempotencyKey: "r" }, "admin");
  await cancelPayment(payment._id, { revision: 0, postingDate: "2026-12-03", reason: "Void receipt" }, "admin");
  const asOf = partyStatement("receivable", [item], [payment], f.data.FinanceJournal, "2026-12-02", "2026-12-02");
  assert.equal(asOf.opening, "100.00"); assert.equal(asOf.movement, "-40.00"); assert.equal(asOf.closing, "60.00");
  const latest = partyStatement("receivable", [item], [payment], f.data.FinanceJournal, "2026-12-03", "2026-12-03");
  assert.equal(latest.opening, "60.00"); assert.equal(latest.movement, "40.00"); assert.equal(latest.closing, "100.00");
});
