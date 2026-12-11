const models = require("../../models/Finance");
const { ensure, date, text, validateLines } = require("./rules");
const { decimal } = require("./money");
const { audit, createJournal, openPeriod, postJournal } = require("./ledger");
const { FinanceJournal: Journal, FinanceAccount: Account } = models;

function snapshot(journal) {
  return {
    postingDate: journal.postingDate, documentDate: journal.documentDate,
    reference: journal.reference, description: journal.description, state: journal.state,
    revision: journal.revision || 0, deletedAt: journal.deletedAt,
    lines: journal.lines.map((line) => ({ accountId: String(line.accountId), debitMinor: line.debitMinor, creditMinor: line.creditMinor, memo: line.memo || "" })),
  };
}
async function assertEditable(journal, actorId, isAdmin, allowVoided = false) {
  ensure(allowVoided || !journal?.isVoided, "journal.immutable", 409);
  ensure(journal && journal.sourceType === "manual" && ["draft", "posted"].includes(journal.state) && !journal.reversedBy && !journal.reversalOf, "journal.immutable", 409);
  ensure(isAdmin || String(journal.createdBy) === String(actorId), "access.denied", 403);
  ensure(journal.lines.every((line) => line.reconcileState !== "y"), "bank.closed", 409);
  for (const [Model, filter] of [
    [models.FinanceOpenItem, { journalId: journal._id }],
    [models.FinancePayment, { journalId: journal._id }],
    [models.FinanceStatementLine, { journalId: journal._id }],
    [models.FinanceSchedule, { templateJournalId: journal._id }],
  ]) ensure(!(await Model.exists(filter)), "journal.linked", 409);
  await openPeriod(journal.postingDate);
  ensure(!(await models.FinanceStatement.exists({
    accountId: { $in: journal.lines.map((line) => line.accountId) },
    state: "reconciled", to: { $gte: journal.postingDate },
  })), "bank.closed", 409);
}
async function manualLines(input) {
  ensure(Array.isArray(input.lines), "journal.lines");
  const raw = input.lines.filter((line) => {
    ensure(line && typeof line === "object", "journal.lines");
    return line.accountId || (line.debit && !/^0+(\.0+)?$/.test(line.debit)) || (line.credit && !/^0+(\.0+)?$/.test(line.credit)) || line.memo;
  });
  const accounts = await Account.find({ _id: { $in: raw.map((line) => line.accountId) } }).lean();
  ensure(accounts.every((account) => !["receivable", "payable"].includes(account.accountType)), "account.invalid");
  return { raw, normalized: validateLines(raw, accounts) };
}
async function recordTransaction(input, actorId, provenance = {}) {
  const { raw } = await manualLines(input);
  return createJournal({ ...input, lines: raw }, actorId, {
    sourceType: "manual", sourceKey: "manual:" + text(input.idempotencyKey, 100), post: true, ...provenance,
  });
}
async function editTransaction(id, input, actorId, isAdmin = false) {
  const journal = await Journal.findById(id);
  ensure(journal && !journal.deletedAt, "record.missing", 404);
  await assertEditable(journal, actorId, isAdmin);
  ensure(Number.isSafeInteger(input.revision) && input.revision === (journal.revision || 0), "journal.stale", 409);
  const at = date(input.postingDate);
  await openPeriod(at);
  ensure(!input.currency || input.currency === "IDR", "account.currency");
  ensure(["operating", "investing", "financing", "unclassified"].includes(input.cashFlowCategory || "unclassified"), "input.invalid");
  const { normalized } = await manualLines(input);
  ensure(!(await models.FinanceStatement.exists({
    accountId: { $in: normalized.map((line) => line.accountId) }, state: "reconciled", to: { $gte: at },
  })), "bank.closed", 409);
  const previous = snapshot(journal);
  if (at === journal.postingDate) {
    const preserved = new Set();
    for (const line of normalized) {
      const index = journal.lines.findIndex((old, i) => !preserved.has(i) && String(old.accountId) === String(line.accountId) && old.debitMinor === line.debitMinor && old.creditMinor === line.creditMinor);
      if (index >= 0) { preserved.add(index); line.reconcileState = journal.lines[index].reconcileState || "n"; }
    }
  }
  journal.lines = normalized;
  journal.postingDate = at;
  journal.documentDate = date(input.documentDate || at);
  journal.reference = text(input.reference || "", 100, false);
  journal.description = text(input.description || "", 500, false);
  journal.cashFlowCategory = input.cashFlowCategory || "unclassified";
  journal.revision = (journal.revision || 0) + 1;
  await journal.save();
  if (journal.state === "draft") await postJournal(journal._id, actorId);
  await audit(actorId, "transaction.edit", id, { previous, revision: journal.revision });
  return journal;
}
async function duplicateTransaction(id, input, actorId) {
  const original = await Journal.findById(id).lean();
  ensure(original && !original.deletedAt && !original.isVoided && ["manual", "transfer"].includes(original.sourceType), "journal.immutable", 409);
  return recordTransaction({
    postingDate: date(input.postingDate), reference: input.reference || "", description: original.description,
    cashFlowCategory: original.cashFlowCategory, idempotencyKey: input.idempotencyKey,
    lines: original.lines.map((line) => ({ accountId: String(line.accountId), debit: decimal(line.debitMinor), credit: decimal(line.creditMinor), memo: line.memo || "" })),
  }, actorId, { sourceSnapshot: { duplicatedFrom: String(id) } });
}
async function archiveTransaction(id, input, actorId, isAdmin, restoring = false) {
  const journal = await Journal.findById(id);
  ensure(journal && Boolean(journal.deletedAt) === restoring, "record.missing", 404);
  await assertEditable(journal, actorId, isAdmin);
  ensure(input.revision === (journal.revision || 0), "journal.stale", 409);
  const reason = text(input.reason, 500), previous = snapshot(journal);
  if (restoring) {
    await manualLines({ lines: journal.lines.map((line) => ({ accountId: String(line.accountId), debit: decimal(line.debitMinor), credit: decimal(line.creditMinor), memo: line.memo || "" })) });
    journal.deletedAt = null; journal.deletedBy = undefined; journal.deletionReason = "";
  } else {
    journal.deletedAt = new Date(); journal.deletedBy = actorId; journal.deletionReason = reason;
  }
  journal.revision = (journal.revision || 0) + 1;
  await journal.save();
  await audit(actorId, restoring ? "transaction.restore" : "transaction.delete", id, { reason, previous, revision: journal.revision });
  return journal;
}
module.exports = { recordTransaction, editTransaction, duplicateTransaction, archiveTransaction };

async function voidTransaction(id, input, actorId, isAdmin, restoring = false) {
 const journal = await Journal.findById(id);
 ensure(journal && !journal.deletedAt && journal.state === "posted", "journal.immutable", 409);
 await assertEditable(journal, actorId, isAdmin, true);
 ensure(Boolean(journal.isVoided) === restoring && input.revision === (journal.revision || 0), "journal.stale", 409);
 const reason = text(input.reason, 500), previous = snapshot(journal);
 if (restoring) {
  const raw = journal.voidedLines.map(l=>({accountId:String(l.accountId),debit:decimal(l.debitMinor),credit:decimal(l.creditMinor),memo:l.memo}));
  await manualLines({lines:raw});
  journal.lines = journal.voidedLines.map(l=>l.toObject?l.toObject():{...l});
  journal.isVoided=false; journal.voidedLines=undefined; journal.voidReason="";
 } else {
  journal.voidedLines=journal.lines.map(l=>l.toObject?l.toObject():{...l});
  journal.lines=journal.lines.map(l=>({accountId:l.accountId,debitMinor:"0",creditMinor:"0",memo:l.memo,reconcileState:"v"}));
  journal.isVoided=true; journal.voidReason=reason;
 }
 journal.revision=(journal.revision||0)+1;
 await journal.save();
 await audit(actorId,restoring?"transaction.unvoid":"transaction.void",id,{reason,previous,revision:journal.revision});
 return journal;
}
module.exports.voidTransaction=voidTransaction;
