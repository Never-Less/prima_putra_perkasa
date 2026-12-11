const {
  FinancePayment: Payment, FinanceAllocation: Allocation, FinanceOpenItem: Item,
  FinanceJournal: Journal, FinanceAccount: Account, FinanceStatement: Statement, FinanceSchedule: Schedule,
} = require("../../models/Finance");
const { Customer } = require("../../models/Customer");
const { Supplier } = require("../../models/Supplier");
const { ensure, date, text, validateLines } = require("./rules");
const { minor, decimal } = require("./money");
const { allocationNet, adjustAllocation, latestAllocationDate, maxAllocationBalance } = require("./allocations");
const { typedAccount } = require("./business");
const { audit, openPeriod, reversePaymentPosting } = require("./ledger");

async function replacePaymentAllocations(id, input, actorId) {
  const payment = await Payment.findById(id);
  ensure(payment && !payment.canceledOn, "record.missing", 404);
  ensure(Number.isSafeInteger(input.revision) && input.revision === (payment.revision || 0), "journal.stale", 409);
  const at = date(input.allocationDate), reason = text(input.reason, 500);
  ensure(at >= payment.postingDate, "allocation.date");
  await openPeriod(at);
  const journal = await Journal.findById(payment.journalId);
  ensure(journal?.state === "posted", "journal.immutable", 409);
  ensure(Array.isArray(input.allocations) && input.allocations.length <= 100, "input.invalid");
  const targets = new Map();
  for (const line of input.allocations) {
    ensure(line && typeof line.openItemId === "string" && !targets.has(line.openItemId), "input.invalid");
    const value = minor(line.amount);
    if (value > 0n) targets.set(line.openItemId, value);
  }
  ensure([...targets.values()].reduce((sum, value) => sum + value, 0n) <= BigInt(payment.amountMinor), "allocation.excess");
  const current = await Allocation.find({ paymentId: id });
  ensure(current.every((row) => at >= latestAllocationDate(row)), "allocation.date");
  for (const [itemId, value] of targets) {
    const item = await Item.findById(itemId);
    ensure(item && item.state !== "unposted" && item.kind === payment.kind && String(item.partyId) === String(payment.partyId) &&
      String(item.controlAccountId) === String(payment.controlAccountId), "allocation.party");
    ensure(at >= item.postingDate && at >= item.documentDate, "allocation.date");
    const others = (await Allocation.find({ openItemId: itemId }).lean()).filter((row) => String(row.paymentId) !== String(id));
    ensure(value <= BigInt(item.amountMinor) - maxAllocationBalance(others, at), "allocation.excess");
  }
  const previous = current.map((row) => ({ openItemId: String(row.openItemId), amount: decimal(allocationNet(row)) }));
  for (const row of current) {
    const target = targets.get(String(row.openItemId)) || 0n;
    if (adjustAllocation(row, target, at, actorId, reason)) await row.save();
    targets.delete(String(row.openItemId));
  }
  for (const [openItemId, value] of targets) await Allocation.create({
    paymentId: id, openItemId, amountMinor: String(value), allocationDate: at, allocatedBy: actorId,
  });
  payment.revision = (payment.revision || 0) + 1;
  await payment.save();
  await audit(actorId, "payment.reallocate", id, { reason, effectiveDate: at, previous, allocations: input.allocations });
  return payment;
}
async function cancelPayment(id, input, actorId) {
  const payment = await Payment.findById(id);
  ensure(payment && !payment.canceledOn, "record.missing", 404);
  ensure(Number.isSafeInteger(input.revision) && input.revision === (payment.revision || 0), "journal.stale", 409);
  const at = date(input.postingDate), reason = text(input.reason, 500);
  ensure(at >= payment.postingDate, "allocation.date");
  const allocations = await Allocation.find({ paymentId: id });
  ensure(allocations.every((row) => at >= latestAllocationDate(row)), "allocation.date");
  const reversal = await reversePaymentPosting(payment.journalId, { postingDate: at, reason }, actorId);
  for (const row of allocations)
    if (adjustAllocation(row, 0n, at, actorId, reason)) await row.save();
  payment.canceledOn = at;
  payment.cancellationReason = reason;
  payment.reversalJournalId = reversal._id;
  payment.revision = (payment.revision || 0) + 1;
  await payment.save();
  await audit(actorId, "payment.cancel", id, { effectiveDate: at, reason, reversalJournalId: reversal._id });
  return { payment, journal: reversal };
}
async function assignJournalAsPayment(journalId, input, actorId) {
  ensure(["receivable", "payable"].includes(input.kind), "input.invalid");
  const journal = await Journal.findById(journalId);
  ensure(journal && journal.state === "posted" && !journal.isVoided && journal.sourceType === "manual" && !journal.deletedAt, "payment.assign", 409);
  ensure(input.revision === (journal.revision || 0), "journal.stale", 409);
  ensure(journal.lines.length === 2 && !(await Payment.exists({ journalId })), "payment.assign", 409);
  ensure(!(await Schedule.exists({ templateJournalId: journalId })), "journal.linked", 409);
  await openPeriod(journal.postingDate);
  await typedAccount(input.bankAccountId, ["bank", "cash"]);
  await typedAccount(input.controlAccountId, [input.kind]);
  const party = await (input.kind === "receivable" ? Customer : Supplier).findById(input.partyId).lean();
  ensure(party, "party.missing");
  const bank = journal.lines.filter((line) => String(line.accountId) === input.bankAccountId);
  ensure(bank.length === 1, "payment.assign");
  ensure(!(await Statement.exists({ accountId: input.bankAccountId, state: "reconciled", to: { $gte: journal.postingDate } })), "bank.closed", 409);
  const value = BigInt(bank[0].debitMinor) - BigInt(bank[0].creditMinor);
  const amount = input.kind === "receivable" ? value : -value;
  ensure(amount > 0n, "payment.assign");
  const reason = text(input.reason, 500);
  const previous = journal.lines.map((line) => ({ accountId: String(line.accountId), debitMinor: line.debitMinor, creditMinor: line.creditMinor, memo: line.memo }));
  const other = journal.lines.find((line) => line !== bank[0]);
  const counter = await Account.findById(other.accountId);
  ensure(counter && !["receivable", "payable", "bank", "cash"].includes(counter.accountType), "payment.assign");
  const bankIndex = journal.lines.findIndex((line) => line === bank[0]);
  const rawLines = journal.lines.map((line, index) => index === bankIndex
    ? { accountId: input.bankAccountId, debit: decimal(line.debitMinor), credit: decimal(line.creditMinor), memo: line.memo || "" }
    : { accountId: input.controlAccountId, debit: value < 0n ? decimal(-value) : "0", credit: value > 0n ? decimal(value) : "0", memo: line.memo || "" });
  const accounts = await Account.find({ _id: { $in: rawLines.map((line) => line.accountId) } }).lean();
  const lines = validateLines(rawLines, accounts);
  lines[bankIndex].reconcileState = bank[0].reconcileState || "n";
  if (bank[0].reconcileDate) lines[bankIndex].reconcileDate = bank[0].reconcileDate;
  const payment = await Payment.create({
    kind: input.kind, partyId: party._id, partyName: input.kind === "receivable" ? party.nama : party.namaSupplier,
    journalId, reference: journal.reference || String(journal._id), postingDate: journal.postingDate, controlAccountId: input.controlAccountId, amountMinor: String(amount),
  });
  journal.lines = lines;
  journal.sourceType = "payment";
  journal.sourceId = String(payment._id);
  journal.sourceSnapshot = { assignedFrom: "manual", previousSplits: previous };
  journal.revision = (journal.revision || 0) + 1;
  await journal.save();
  if (input.allocations?.length) {
    const { allocate } = require("./business");
    await allocate(payment._id, input.allocations, input.allocationDate || journal.postingDate, actorId);
  }
  await audit(actorId, "payment.assign", payment._id, { reason, journalId, previous });
  return { journal, payment };
}
module.exports = { replacePaymentAllocations, cancelPayment, assignJournalAsPayment };
