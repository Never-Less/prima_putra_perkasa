const { createHash } = require("node:crypto");
const { FinanceStatement: Statement, FinanceStatementLine: Line, FinanceJournal: Journal } = require("../../models/Finance");
const { ensure, text } = require("./rules");
const { openPeriod, audit, createJournal } = require("./ledger");
const { decimal } = require("./money");
const { registerLines } = require("./register");
const { matchLine } = require("./bank");

async function clearSplit(id, index, state, actorId) {
  ensure(Number.isInteger(index) && ["n", "c"].includes(state), "input.invalid");
  const journal = await Journal.findById(id);
  ensure(journal && !journal.deletedAt && !journal.isVoided && ["posted", "reversed"].includes(journal.state) && journal.lines[index], "record.missing", 404);
  ensure(!(await Line.exists({ journalId: id, lineIndex: index })), "bank.matched", 409);
  const { typedAccount } = require("./business");
  await typedAccount(journal.lines[index].accountId, ["bank", "cash"]);
  ensure(journal.lines[index].reconcileState !== "y", "bank.closed", 409);
  await openPeriod(journal.postingDate);
  const previous = journal.lines[index].reconcileState || "n";
  journal.lines[index].reconcileState = state;
  journal.revision = (journal.revision || 0) + 1;
  await journal.save();
  await audit(actorId, "bank.clear", id, { lineIndex: index, previous, state });
}
async function saveSelections(id, selections, actorId) {
  const statement = await Statement.findById(id);
  ensure(statement && statement.state === "draft" && statement.mode === "manual", "bank.match", 409);
  ensure(Array.isArray(selections) && selections.length <= 1000, "input.invalid");
  const before = await Line.find({ statementId: id }).lean();
  const keys = new Set();
  for (const selected of selections) {
    ensure(selected && typeof selected.journalId === "string" && Number.isInteger(selected.lineIndex), "input.invalid");
    const key = selected.journalId + ":" + selected.lineIndex;
    ensure(!keys.has(key), "input.invalid"); keys.add(key);
    const journal = await Journal.findById(selected.journalId);
    const split = journal?.lines[selected.lineIndex];
    ensure(journal && ["posted", "reversed"].includes(journal.state) && !journal.deletedAt && !journal.isVoided &&
      split && String(split.accountId) === String(statement.accountId) && journal.postingDate <= statement.to, "bank.match");
    const other = await Line.findOne({ matchKey: key }).lean();
    ensure(!other || String(other.statementId) === String(id), "bank.matched", 409);
    if (before.some((line) => line.matchKey === key)) continue;
    await Line.create({
      statementId: id, accountId: statement.accountId, date: journal.postingDate,
      reference: journal.reference || String(journal._id), description: journal.description || "",
      signedMinor: String(BigInt(split.debitMinor) - BigInt(split.creditMinor)),
      journalId: selected.journalId, lineIndex: selected.lineIndex, matchKey: key,
      fingerprint: createHash("sha256").update("reconcile:" + id + ":" + key).digest("hex"),
    });
    if (split.reconcileState !== "y") split.reconcileState = "c";
    journal.revision = (journal.revision || 0) + 1;
    await journal.save();
  }
  const removed = before.filter((line) => !keys.has(line.matchKey));
  if (removed.length) await Line.deleteMany({ _id: { $in: removed.map((line) => line._id) } });
  await audit(actorId, "bank.select", id, { previous: before.map((line) => line.matchKey), selected: [...keys] });
}
async function markReconciled(statement, rows, state) {
  for (const row of rows) {
    const journal = await Journal.findById(row.journalId);
    const split = journal?.lines[row.lineIndex];
    ensure(split && !journal.deletedAt, "bank.match");
    split.reconcileState = state;
    split.reconcileDate = state === "y" ? statement.to : undefined;
    journal.revision = (journal.revision || 0) + 1;
    await journal.save();
  }
}
async function reopenStatement(id, reason, actorId) {
  const statement = await Statement.findById(id);
  ensure(statement?.state === "reconciled", "bank.match", 409);
  ensure(!(await Statement.exists({ accountId: statement.accountId, state: "reconciled", to: { $gt: statement.to } })), "bank.reopenOrder", 409);
  await openPeriod(statement.to);
  const why = text(reason, 500), rows = await Line.find({ statementId: id }).lean();
  await markReconciled(statement, rows, "c");
  statement.state = "draft"; statement.reconciledBy = undefined;
  await statement.save();
  await audit(actorId, "bank.reopen", id, { reason: why });
}
async function recordUnmatchedLine(id, input, actorId) {
  const row = await Line.findById(id);
  ensure(row && !row.journalId, "bank.match", 409);
  const statement = await Statement.findById(row.statementId);
  ensure(statement?.state === "draft" && statement.mode !== "manual", "bank.match", 409);
  const value = BigInt(row.signedMinor);
  const lines = await registerLines({
    accountId: String(row.accountId), transferAccountId: input.transferAccountId,
    debit: value > 0n ? decimal(value) : "0", credit: value < 0n ? decimal(-value) : "0",
  });
  const journal = await createJournal({
    postingDate: row.date, reference: row.reference, description: row.description || row.reference,
    cashFlowCategory: input.cashFlowCategory || "unclassified", lines,
  }, actorId, { sourceType: "manual", sourceKey: "bank-line:" + id, sourceSnapshot: { bankLineId: id }, post: true });
  const index = journal.lines.findIndex((split) => String(split.accountId) === String(row.accountId));
  matchLine(row, journal, index);
  row.journalId = journal._id; row.lineIndex = index; row.matchKey = journal._id + ":" + index;
  await row.save();
  await audit(actorId, "bank.record", id, { journalId: journal._id });
  return journal;
}
module.exports = { clearSplit, saveSelections, markReconciled, reopenStatement, recordUnmatchedLine };
async function discardStatement(id, reason, actorId) {
  const statement = await Statement.findById(id);
  ensure(statement?.state === "draft", "bank.match", 409);
  await openPeriod(statement.to);
  const rows = await Line.find({ statementId: id }).lean();
  await audit(actorId, "bank.discard", id, { reason: text(reason, 500), statement: statement.toObject(), lines: rows });
  await Line.deleteMany({ statementId: id });
  await Statement.deleteOne({ _id: id });
}
module.exports.discardStatement = discardStatement;
