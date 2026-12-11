const { randomUUID } = require("node:crypto");
const {
  FinanceAccount: Account,
  FinanceJournal: Journal,
  FinancePeriod: Period,
  FinanceAudit: Audit,
} = require("../../models/Finance");
const { ensure, date, text, validateLines } = require("./rules");
const { decimal } = require("./money");
async function audit(actorId, action, recordId, details) {
  await Audit.create({ actorId, action, recordId: String(recordId), details });
}
async function openPeriod(postingDate) {
  date(postingDate);
  ensure(
    !(await Period.exists({ month: postingDate.slice(0, 7), isLocked: true })),
    "period.locked",
    409,
  );
}
function serializeJournal(doc) {
  const row = doc.toObject ? doc.toObject() : doc;
  return {
    ...row,
    lines: row.lines.map((l) => ({
      ...l,
      debit: decimal(l.debitMinor),
      credit: decimal(l.creditMinor),
    })),
  };
}
async function createJournal(input, actorId, source = {}) {
  ensure(!input.currency || input.currency === "IDR", "account.currency");
  ensure(
    !input.cashFlowCategory ||
      ["operating", "investing", "financing", "unclassified"].includes(
        input.cashFlowCategory,
      ),
    "input.invalid",
  );
  const sourceKey = source.sourceKey || `manual:${randomUUID()}`;
  ensure(!(await Journal.exists({ sourceKey })), "source.duplicate", 409);
  ensure(
    Array.isArray(input.lines) &&
      input.lines.length >= 2 &&
      input.lines.length <= 200 &&
      input.lines.every((line) => line && typeof line === "object"),
    "journal.lines",
  );
  const accounts = await Account.find({
    _id: { $in: (input.lines || []).map((l) => l.accountId) },
  }).lean();
  const lines = validateLines(input.lines, accounts);
  const [journal] = await Journal.create([
    {
      postingDate: date(input.postingDate),
      documentDate: date(input.documentDate || input.postingDate),
      reference: text(input.reference || "", 100, source.sourceType !== "manual" && Boolean(source.sourceType)),
      description: text(input.description || "", 500, source.sourceType !== "manual" && Boolean(source.sourceType)),
      lines,
      state: "draft",
      currency: "IDR",
      cashFlowCategory: input.cashFlowCategory || "unclassified",
      createdBy: actorId,
      sourceKey,
      sourceType: source.sourceType || "manual",
      sourceId: source.sourceId,
      sourceSnapshot: source.sourceSnapshot,
      taxInvoiceReference: text(input.taxInvoiceReference || "", 100, false),
      reversalOf: source.reversalOf,
    },
  ]);
  await audit(actorId, "journal.create", journal._id, { sourceKey });
  if (source.post) return postJournal(journal._id, actorId);
  return journal;
}
async function postJournal(id, actorId) {
  const journal = await Journal.findById(id);
  ensure(journal, "record.missing", 404);
  ensure(
    journal.state === "draft" && !journal.deletedAt,
    "journal.immutable",
    409,
  );
  await openPeriod(journal.postingDate);
  const accounts = await Account.find({
    _id: { $in: journal.lines.map((l) => l.accountId) },
  }).lean();
  const { FinanceStatement } = require("../../models/Finance");
  ensure(
    !(await FinanceStatement.exists({
      state: "reconciled",
      accountId: { $in: accounts.map((a) => a._id) },
      to: { $gte: journal.postingDate },
    })),
    "bank.closed",
    409,
  );
  validateLines(
    journal.lines.map((l) => ({
      accountId: l.accountId,
      debit: decimal(l.debitMinor),
      credit: decimal(l.creditMinor),
      memo: l.memo,
    })),
    accounts,
  );
  journal.state = "posted";
  journal.postedBy = actorId;
  await journal.save();
  await audit(actorId, "journal.post", journal._id, {
    postingDate: journal.postingDate,
  });
  return journal;
}
async function reverseJournal(id, input, actorId) {
  return reversePosting(id, input, actorId, ["manual", "transfer"]);
}
async function reversePaymentPosting(id, input, actorId) {
  return reversePosting(id, input, actorId, ["payment"]);
}
async function reversePosting(id, input, actorId, allowed) {
  const original = await Journal.findById(id);
  ensure(original, "record.missing", 404);
  ensure(
    original.state === "posted" && !original.deletedAt && !original.isVoided && original.sourceType !== "reversal",
    "journal.immutable",
    409,
  );
  // Business allocations need a dedicated credit/refund workflow; never invalidate them indirectly.
  ensure(
    allowed.includes(original.sourceType),
    "reversal.business",
    409,
  );
  const { FinanceStatementLine } = require("../../models/Finance");
  ensure(
    !(await FinanceStatementLine.exists({ journalId: original._id })),
    "bank.matched",
    409,
  );
  const reason = text(input.reason, 500);
  ensure(date(input.postingDate) >= original.postingDate, "date.invalid");
  const reversed = await createJournal(
    {
      postingDate: input.postingDate,
      reference: original.reference.slice(0, 95) + "/REV",
      description: reason,
      cashFlowCategory: original.cashFlowCategory,
      lines: original.lines.map((l) => ({
        accountId: l.accountId,
        debit: decimal(l.creditMinor),
        credit: decimal(l.debitMinor),
        memo: l.memo,
      })),
    },
    actorId,
    {
      sourceKey: `reverse:${id}`,
      sourceType: "reversal",
      sourceId: String(id),
      reversalOf: id,
      post: true,
    },
  );
  original.state = "reversed";
  original.reversedBy = reversed._id;
  await original.save();
  await audit(actorId, "journal.reverse", original._id, {
    reversalId: reversed._id,
    reason,
  });
  return reversed;
}
module.exports = {
  audit,
  openPeriod,
  serializeJournal,
  createJournal,
  postJournal,
  reverseJournal,
  reversePaymentPosting,
  deleteDraftJournal,
  restoreDraftJournal,
  updateDraftJournal,
};
async function draftLifecycle(id, input, actorId, restoring) {
  const journal = await Journal.findById(id);
  ensure(journal, "record.missing", 404);
  ensure(
    journal.state === "draft" &&
      journal.sourceType === "manual" &&
      Boolean(journal.deletedAt) === restoring,
    "journal.deleteBlocked",
    409,
  );
  const reason = text(input.reason, 500);
  await openPeriod(journal.postingDate);
  const {
    FinanceOpenItem,
    FinancePayment,
    FinanceStatementLine,
    FinanceSchedule,
  } = require("../../models/Finance");
  for (const [Model, filter] of [
    [
      Journal,
      { $or: [{ reversalOf: journal._id }, { reversedBy: journal._id }] },
    ],
    [FinanceOpenItem, { journalId: journal._id }],
    [FinancePayment, { journalId: journal._id }],
    [FinanceStatementLine, { journalId: journal._id }],
    [FinanceSchedule, { templateJournalId: journal._id }],
  ])
    ensure(!(await Model.exists(filter)), "journal.linked", 409);
  const previous = journal.toObject();
  if (restoring) {
    const accounts = await Account.find({
      _id: { $in: journal.lines.map((l) => l.accountId) },
    }).lean();
    validateLines(
      journal.lines.map((l) => ({
        accountId: l.accountId,
        debit: decimal(l.debitMinor),
        credit: decimal(l.creditMinor),
        memo: l.memo,
      })),
      accounts,
    );
    journal.deletedAt = null;
    journal.deletedBy = undefined;
    journal.deletionReason = "";
  } else {
    journal.deletedAt = new Date();
    journal.deletedBy = actorId;
    journal.deletionReason = reason;
  }
  journal.revision = (journal.revision || 0) + 1;
  await journal.save();
  await audit(
    actorId,
    restoring ? "journal.restore" : "journal.delete",
    journal._id,
    { reason, previous },
  );
  return journal;
}
function deleteDraftJournal(id, input, actorId) {
  return draftLifecycle(id, input, actorId, false);
}
function restoreDraftJournal(id, input, actorId) {
  return draftLifecycle(id, input, actorId, true);
}
async function updateDraftJournal(id, input, actorId) {
  const journal = await Journal.findById(id);
  ensure(journal, "record.missing", 404);
  ensure(
    journal.state === "draft" &&
      journal.sourceType === "manual" &&
      !journal.deletedAt,
    "journal.immutable",
    409,
  );
  ensure(
    Number.isSafeInteger(input.revision) &&
      input.revision === (journal.revision || 0),
    "journal.stale",
    409,
  );
  ensure(!input.currency || input.currency === "IDR", "account.currency");
  ensure(
    ["operating", "investing", "financing", "unclassified"].includes(
      input.cashFlowCategory || "unclassified",
    ),
    "input.invalid",
  );
  ensure(
    Array.isArray(input.lines) &&
      input.lines.length >= 2 &&
      input.lines.length <= 200 &&
      input.lines.every((l) => l && typeof l === "object"),
    "journal.lines",
  );
  const postingDate = date(input.postingDate);
  await openPeriod(journal.postingDate);
  await openPeriod(postingDate);
  const { FinanceSchedule } = require("../../models/Finance");
  ensure(
    !(await FinanceSchedule.exists({ templateJournalId: journal._id })),
    "journal.linked",
    409,
  );
  const accounts = await Account.find({
    _id: { $in: input.lines.map((l) => l.accountId) },
  }).lean();
  ensure(
    accounts.every((a) => !["receivable", "payable"].includes(a.accountType)),
    "account.invalid",
  );
  const lines = validateLines(input.lines, accounts);
  const previous = journal.toObject();
  journal.postingDate = postingDate;
  journal.documentDate = date(input.documentDate || postingDate);
  journal.reference = text(input.reference, 100);
  journal.description = text(input.description, 500);
  journal.cashFlowCategory = input.cashFlowCategory || "unclassified";
  journal.taxInvoiceReference = text(
    input.taxInvoiceReference || "",
    100,
    false,
  );
  journal.lines = lines;
  journal.revision = (journal.revision || 0) + 1;
  await journal.save();
  await audit(actorId, "journal.update", journal._id, {
    previous,
    revision: journal.revision,
  });
  return journal;
}
