const { ensure } = require("./rules");
const { decimal } = require("./money");
function partyStatement(kind, items, payments, journals, from, to) {
  ensure(["receivable", "payable"].includes(kind), "input.invalid");
  const linked = new Map();
  for (const item of items) linked.set(String(item.journalId), { control: String(item.controlAccountId), reference: item.reference, type: "document" });
  for (const payment of payments) {
    linked.set(String(payment.journalId), { control: String(payment.controlAccountId), reference: payment.reference, type: "payment" });
    if (payment.refundJournalId) linked.set(String(payment.refundJournalId), {control:String(payment.controlAccountId),reference:payment.reference,type:"refund"});
    if (payment.reversalJournalId) linked.set(String(payment.reversalJournalId), { control: String(payment.controlAccountId), reference: payment.reference, type: "reversal" });
  }
  let opening = 0n, movement = 0n;
  const rows = [];
  for (const journal of [...journals].sort((a, b) => a.postingDate.localeCompare(b.postingDate) || String(a._id).localeCompare(String(b._id)))) {
    const association = linked.get(String(journal._id));
    if (!association || journal.deletedAt || !["posted", "reversed"].includes(journal.state) || journal.postingDate > to) continue;
    const amount = journal.lines.filter((line) => String(line.accountId) === association.control).reduce((sum, line) => sum + (BigInt(line.debitMinor) - BigInt(line.creditMinor)) * (kind === "receivable" ? 1n : -1n), 0n);
    if (journal.postingDate < from) { opening += amount; continue; }
    movement += amount;
    rows.push({ journalId: String(journal._id), postingDate: journal.postingDate, reference: association.reference, description: journal.description, type: association.type, amount: decimal(amount), balance: decimal(opening + movement) });
  }
  return { opening: decimal(opening), movement: decimal(movement), closing: decimal(opening + movement), rows };
}
module.exports = { partyStatement };
