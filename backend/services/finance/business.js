const { randomUUID } = require("node:crypto");
const { Invoice } = require("../../models/Invoice");
const { Pembelian } = require("../../models/Pembelian");
const { Customer } = require("../../models/Customer");
const { Supplier } = require("../../models/Supplier");
const {
  FinanceAccount: Account,
  FinanceJournal: Journal,
  FinanceOpenItem: Item,
  FinancePayment: Payment,
  FinanceAllocation: Allocation,
} = require("../../models/Finance");
const { minor, decimal } = require("./money");
const { ensure, date, text, jakartaDay, validateLines } = require("./rules");
const { createJournal, postJournal, audit, openPeriod } = require("./ledger");
const { allocationNet, adjustAllocation, maxAllocationBalance } = require("./allocations");
async function typedAccount(id, types) {
  const account = await Account.findById(id);
  ensure(
    account &&
      account.isActive &&
      !account.isPlaceholder &&
      types.includes(account.accountType),
    "account.invalid",
  );
  return account;
}
function sourceMoney(value) {
  ensure(
    typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= Number.MAX_SAFE_INTEGER / 100,
    "source.precision",
  );
  return minor(String(value)); // Reject, never silently round legacy values with >2 decimals.
}
function day(value) {
  return jakartaDay(value);
}
function invoiceLines({ total, subtotal, tax }, control, revenue, taxAccount) {
  ensure(total > 0n && total === subtotal + tax, "source.total");
  return [
    { accountId: control, debit: decimal(total), credit: "0" },
    ...(subtotal > 0n
      ? [{ accountId: revenue, debit: "0", credit: decimal(subtotal) }]
      : []),
    ...(tax > 0n
      ? [{ accountId: taxAccount, debit: "0", credit: decimal(tax) }]
      : []),
  ];
}
async function postSource(kind, sourceId, input, actorId) {
  ensure(["receivable", "payable"].includes(kind), "input.invalid");
  const sourceKey = `${kind}:${sourceId}`;
  let repost;
  if (await Journal.exists({ sourceKey })) {
    ensure(input.repost === true, "source.duplicate", 409);
    const item = await Item.findOne({ kind, sourceId });
    const journal = item && await Journal.findById(item.journalId);
    ensure(item?.state === "unposted" && journal?.state === "draft", "source.duplicate", 409);
    repost = { item, journal };
  }
  const receivable = kind === "receivable";
  const source = await (receivable ? Invoice : Pembelian)
    .findById(sourceId)
    .lean();
  ensure(source, "record.missing", 404);
  // Legacy paid flags are not evidence of ledger receipts. Require an explicit cutover review.
  ensure(
    receivable ? !source.isPaid && !source.tanggalBayar : !source.tanggalBayar,
    "source.paid",
    409,
  );
  const partyId = receivable ? source.idCustomer : source.idSupplier;
  const party =
    partyId &&
    (await (receivable ? Customer : Supplier).findById(partyId).lean());
  ensure(party, "party.missing");
  await typedAccount(input.controlAccountId, [kind]);
  await typedAccount(
    input.counterAccountId,
    receivable ? ["income"] : ["expense", "asset"],
  );
  const total = sourceMoney(receivable ? source.grandTotal : source.nilaiNota);
  const tax = receivable
    ? sourceMoney(source.ppnAmount)
    : minor(input.taxAmount || "0");
  const subtotal = receivable ? sourceMoney(source.subtotal) : total - tax;
  ensure(subtotal > 0n, "source.total");
  if (tax > 0n)
    await typedAccount(
      input.taxAccountId,
      receivable ? ["liability"] : ["asset"],
    );
  const arLines = invoiceLines(
    { total, subtotal, tax },
    input.controlAccountId,
    input.counterAccountId,
    input.taxAccountId,
  );
  const lines = receivable
    ? arLines
    : arLines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }));
  const documentDate = day(receivable ? source.tanggal : source.tanggalNota);
  const reference = receivable
    ? source.noInvoice
    : source.noNota || String(source._id);
  let journal;
  if (repost) {
    journal = repost.journal;
    const accounts = await Account.find({ _id: { $in: lines.map((line) => line.accountId) } }).lean();
    journal.lines = validateLines(lines, accounts);
    journal.postingDate = date(input.postingDate);
    journal.documentDate = documentDate;
    journal.reference = reference; journal.description = reference;
    journal.taxInvoiceReference = text(input.taxInvoiceReference || "", 100, false);
    journal.sourceSnapshot = source;
    journal.revision = (journal.revision || 0) + 1;
    await journal.save();
    journal = await postJournal(journal._id, actorId);
    await audit(actorId, "source.repost", sourceId, { kind, journalId: journal._id });
  } else journal = await createJournal(
    {
      postingDate: input.postingDate,
      documentDate,
      reference,
      description: reference,
      taxInvoiceReference: input.taxInvoiceReference,
      lines,
    },
    actorId,
    {
      sourceKey,
      sourceType: receivable ? "invoice" : "bill",
      sourceId: String(sourceId),
      sourceSnapshot: source,
      post: true,
    },
  );
  const itemValues = {
    state: "active",
    kind,
    sourceId,
    journalId: journal._id,
    partyId,
    partyName: receivable ? party.nama : party.namaSupplier,
    reference,
    documentDate,
    postingDate: input.postingDate,
    dueDate: day(
      (receivable ? source.dueDate : source.tanggalJatuhTempo) || documentDate,
    ),
    controlAccountId: input.controlAccountId,
    amountMinor: String(total),
  };
  let item;
  if (repost) { item = repost.item; Object.assign(item, itemValues); await item.save(); }
  else item = await Item.create(itemValues);
  return { journal, item };
}
async function unpostSource(journalId, input, actorId) {
  const journal = await Journal.findById(journalId);
  ensure(journal && journal.state === "posted" && ["invoice", "bill"].includes(journal.sourceType), "journal.immutable", 409);
  ensure(input.revision === (journal.revision || 0), "journal.stale", 409);
  const item = await Item.findOne({ journalId });
  ensure(item && item.state !== "unposted", "record.missing", 404);
  const allocations = await Allocation.find({ openItemId: item._id }).lean();
  ensure(allocations.every((row) => allocationNet(row) === 0n), "source.allocated", 409);
  ensure(!(await Journal.exists({ sourceType: "creditNote", sourceId: String(item._id) })), "source.allocated", 409);
  await openPeriod(journal.postingDate);
  const reason = text(input.reason, 500);
  const previous = { postingDate: journal.postingDate, sourceSnapshot: journal.sourceSnapshot, lines: journal.lines, revision: journal.revision || 0 };
  journal.state = "draft"; journal.revision = (journal.revision || 0) + 1;
  item.state = "unposted";
  await journal.save(); await item.save();
  await audit(actorId, "source.unpost", journalId, { reason, previous });
  return journal;
}
function available(total, allocations, to = "9999-12-31") {
  return (
    BigInt(total) -
    allocations.reduce((sum, a) => sum + allocationNet(a, to), 0n)
  );
}
function validateAllocation(payment, item, amount, paymentUsed, itemUsed) {
  ensure(
    payment.kind === item.kind &&
      String(payment.partyId) === String(item.partyId) &&
      String(payment.controlAccountId) === String(item.controlAccountId),
    "allocation.party",
  );
  ensure(
    amount > 0n &&
      amount <= BigInt(payment.amountMinor) - paymentUsed &&
      amount <= BigInt(item.amountMinor) - itemUsed,
    "allocation.excess",
  );
}
async function allocate(paymentId, allocations, allocationDate, actorId) {
  date(allocationDate);
  await openPeriod(allocationDate);
  ensure(
    Array.isArray(allocations) &&
      allocations.length > 0 &&
      allocations.length <= 100,
    "input.invalid",
  );
  const payment = await Payment.findById(paymentId);
  ensure(payment && !payment.canceledOn && allocationDate >= payment.postingDate, "allocation.date");
  for (const line of allocations) {
    const item = await Item.findById(line.openItemId);
    ensure(item && item.state !== "unposted", "record.missing", 404);
    ensure(
      allocationDate >= item.documentDate && allocationDate >= item.postingDate,
      "allocation.date",
    );
    const amount = minor(line.amount);
    const usedPayment = await Allocation.find({ paymentId }).lean();
    const usedItem = await Allocation.find({ openItemId: item._id }).lean();
    validateAllocation(
      payment,
      item,
      amount,
      maxAllocationBalance(usedPayment, allocationDate),
      maxAllocationBalance(usedItem, allocationDate),
    );
    const previous = usedPayment.find((a) => String(a.openItemId) === String(item._id));
    if (previous) {
      const record = await Allocation.findById(previous._id);
      adjustAllocation(record, allocationNet(record) + amount, allocationDate, actorId, "Additional allocation");
      await record.save();
    } else await Allocation.create({
      paymentId,
      openItemId: item._id,
      amountMinor: String(amount),
      allocationDate,
      allocatedBy: actorId,
    });
  }
  payment.revision = (payment.revision || 0) + 1;
  await payment.save();
  await audit(actorId, "payment.allocate", paymentId, {
    allocations,
    allocationDate,
  });
}
async function createPayment(input, actorId) {
  ensure(["receivable", "payable"].includes(input.kind), "input.invalid");
  const receivable = input.kind === "receivable";
  const party = await (receivable ? Customer : Supplier)
    .findById(input.partyId)
    .lean();
  ensure(party, "party.missing");
  await typedAccount(input.bankAccountId, ["bank", "cash"]);
  await typedAccount(input.controlAccountId, [input.kind]);
  ensure(minor(input.amount) > 0n, "money.invalid");
  const lines = [
    {
      accountId: input.bankAccountId,
      debit: receivable ? input.amount : "0",
      credit: receivable ? "0" : input.amount,
    },
    {
      accountId: input.controlAccountId,
      debit: receivable ? "0" : input.amount,
      credit: receivable ? input.amount : "0",
    },
  ];
  const key = text(input.idempotencyKey, 100);
  const paymentId = randomUUID();
  const journal = await createJournal({ ...input, lines }, actorId, {
    sourceKey: `payment:${key}`,
    sourceType: "payment",
    sourceId: paymentId,
    post: true,
  });
  const payment = await Payment.create({
    kind: input.kind,
    partyId: party._id,
    partyName: receivable ? party.nama : party.namaSupplier,
    journalId: journal._id,
    reference: input.reference,
    postingDate: input.postingDate,
    controlAccountId: input.controlAccountId,
    amountMinor: String(minor(input.amount)),
  });
  if (input.allocations?.length)
    await allocate(payment._id, input.allocations, input.postingDate, actorId);
  return { journal, payment };
}
async function createCreditNote(input, actorId) {
  const item = await Item.findById(input.openItemId).lean();
  ensure(item, "record.missing", 404);
  const original = await Journal.findById(item.journalId).lean();
  ensure(original?.state === "posted", "journal.immutable", 409);
  const credits = await Journal.find({
    sourceType: "creditNote",
    sourceId: String(item._id),
    state: "posted",
  }).lean();
  const amount = minor(input.amount),
    tax = minor(input.taxAmount || "0"),
    subtotal = amount - tax;
  const itemAllocations=await Allocation.find({openItemId:item._id}).lean();
  ensure(itemAllocations.every(a=>a.allocationDate<=input.postingDate && (a.adjustments||[]).every(change=>change.effectiveDate<=input.postingDate)),"allocation.date");
  const outstanding=available(item.amountMinor,itemAllocations);
  ensure(
    amount > 0n &&
      amount <= BigInt(item.amountMinor) &&
      subtotal >= 0n &&
      input.postingDate >= item.postingDate,
    "allocation.excess",
  );
  const applied = amount < outstanding ? amount : outstanding;
  const refund = amount - applied;
  if (refund > 0n) await typedAccount(input.refundBankAccountId, ["bank", "cash"]);
  const taxAccount =
    original.sourceSnapshot &&
    (item.kind === "receivable"
      ? original.sourceSnapshot.ppnAmount > 0
      : original.lines.length === 3)
      ? original.lines[2]?.accountId
      : null;
  const originalTax = taxAccount
    ? BigInt(
        item.kind === "receivable"
          ? original.lines[2].creditMinor
          : original.lines[2].debitMinor,
      )
    : 0n;
  const originalSubtotal = BigInt(item.amountMinor) - originalTax;
  const priorTax = credits.reduce(
    (s, c) => s + BigInt(c.sourceSnapshot.taxMinor),
    0n,
  );
  const priorSubtotal = credits.reduce(
    (s, c) => s + BigInt(c.sourceSnapshot.subtotalMinor),
    0n,
  );
  ensure(
    tax + priorTax <= originalTax &&
      subtotal + priorSubtotal <= originalSubtotal,
    "source.total",
  );
  // Derive all accounts from the original posting, never from a client-supplied account.
  const counter = original.lines[1].accountId;
  const lines = invoiceLines(
    { total: amount, subtotal, tax },
    item.controlAccountId,
    counter,
    taxAccount,
  );
  const journal = await createJournal(
    {
      ...input,
      lines:
        item.kind === "receivable"
          ? lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }))
          : lines,
    },
    actorId,
    {
      sourceKey: `creditNote:${text(input.idempotencyKey, 100)}`,
      sourceType: "creditNote",
      sourceId: String(item._id),
      sourceSnapshot: {
        originalJournalId: original._id,
        taxMinor: String(tax),
        subtotalMinor: String(subtotal),
      },
      post: true,
    },
  );
  const payment = await Payment.create({
    kind: item.kind,
    partyId: item.partyId,
    partyName: item.partyName,
    journalId: journal._id,
    reference: input.reference,
    postingDate: input.postingDate,
    controlAccountId: item.controlAccountId,
    amountMinor: String(applied),
    creditAmountMinor: String(amount),
    refundAmountMinor: String(refund),
  });
  if (applied > 0n) await allocate(
    payment._id,
    [{ openItemId: String(item._id), amount: decimal(applied) }],
    input.postingDate,
    actorId,
  );
  let refundJournal;
  if (refund > 0n) {
    const receivable = item.kind === "receivable", value = decimal(refund);
    refundJournal = await createJournal({ ...input, lines: [
      {accountId:item.controlAccountId,debit:receivable?value:"0",credit:receivable?"0":value},
      {accountId:input.refundBankAccountId,debit:receivable?"0":value,credit:receivable?value:"0"}
    ]}, actorId, {sourceKey:"creditRefund:"+text(input.idempotencyKey,100),sourceType:"creditRefund",sourceId:String(payment._id),sourceSnapshot:{creditNoteJournalId:String(journal._id),amountMinor:String(refund)},post:true});
    payment.refundJournalId=refundJournal._id;
    await payment.save();
    await audit(actorId,"credit.refund",String(payment._id),{journalId:String(refundJournal._id),amountMinor:String(refund)});
  }
  return { journal, payment, refundJournal };
}
module.exports = {
  typedAccount,
  sourceMoney,
  invoiceLines,
  available,
  validateAllocation,
  postSource,
  unpostSource,
  createPayment,
  allocate,
  createCreditNote,
};
