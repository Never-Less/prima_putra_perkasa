const { Invoice } = require("../../models/Invoice");
const { Pembelian } = require("../../models/Pembelian");
const { Customer } = require("../../models/Customer");
const { Supplier } = require("../../models/Supplier");
const {
  FinanceOpenItem: Item,
  FinancePayment: Payment,
  FinanceAllocation: Allocation,
  FinanceJournal: Journal,
} = require("../../models/Finance");
const {
  postSource,
  unpostSource,
  createPayment,
  allocate,
  available,
  createCreditNote,
} = require("../../services/finance/business");
const { serializeJournal } = require("../../services/finance/ledger");
const { decimal } = require("../../services/finance/money");
const { ensure, jakartaDay } = require("../../services/finance/rules");
const { read, mutate, permission, objectId, range } = require("./shared");
const { allocationNet } = require("../../services/finance/allocations");
const { replacePaymentAllocations, cancelPayment, assignJournalAsPayment } = require("../../services/finance/payment-corrections");
const { partyStatement } = require("../../services/finance/party-statement");
module.exports = (router) => {
  router.get("/party-statements/:kind/:id", read(async (req, res) => {
    const kind = req.params.kind, partyId = objectId(req.params.id), { from, to } = range(req.query);
    ensure(["receivable", "payable"].includes(kind), "input.invalid");
    const party = await (kind === "receivable" ? Customer : Supplier).findById(partyId).lean();
    ensure(party, "party.missing", 404);
    const [items, payments] = await Promise.all([Item.find({ kind, partyId }).lean(), Payment.find({ kind, partyId }).lean()]);
    const ids = [...items.map((item) => item.journalId), ...payments.flatMap((payment) => [payment.journalId, ...(payment.refundJournalId ? [payment.refundJournalId] : []), ...(payment.reversalJournalId ? [payment.reversalJournalId] : [])])];
    const journals = await Journal.find({ _id: { $in: ids }, postingDate: { $lte: to }, deletedAt: null, state: { $in: ["posted", "reversed"] } }).lean();
    res.json({ partyName: kind === "receivable" ? party.nama : party.namaSupplier, from, to, ...partyStatement(kind, items, payments, journals, from, to) });
  }));
  router.get(
    "/source-options",
    read(async (req, res) => {
      ensure(
        ["receivable", "payable"].includes(req.query.kind),
        "input.invalid",
      );
      const receivable = req.query.kind === "receivable";
      const sources = await (receivable ? Invoice : Pembelian)
        .find(
          receivable
            ? { isPaid: false, tanggalBayar: null }
            : { tanggalBayar: null, idSupplier: { $ne: null } },
        )
        .select(receivable ? "noInvoice" : "noNota")
        .sort({ _id: -1 })
        .limit(100)
        .lean();
      const posted = await Item.find({ kind: req.query.kind, state: { $ne: "unposted" } })
        .select("sourceId")
        .lean();
      const ids = new Set(posted.map((i) => i.sourceId));
      res.json({
        sources: sources
          .filter((s) => !ids.has(String(s._id)))
          .map((s) => ({
            id: s._id,
            label: (receivable ? s.noInvoice : s.noNota) || String(s._id),
          })),
      });
    }),
  );
  router.get(
    "/party-options",
    read(async (req, res) => {
      ensure(
        ["receivable", "payable"].includes(req.query.kind),
        "input.invalid",
      );
      const receivable = req.query.kind === "receivable";
      const parties = await (receivable ? Customer : Supplier)
        .find()
        .select(receivable ? "nama" : "namaSupplier")
        .sort(receivable ? { nama: 1 } : { namaSupplier: 1 })
        .lean();
      res.json({
        parties: parties.map((p) => ({
          id: p._id,
          label: receivable ? p.nama : p.namaSupplier,
        })),
      });
    }),
  );
  router.post(
    "/sources/:kind/:id/post",
    permission("admin"),
    mutate(async (req, res) => {
      const { journal, item } = await postSource(
        req.params.kind,
        objectId(req.params.id),
        req.body,
        req.user._id,
      );
      res.status(201).json({ journal: serializeJournal(journal), item });
    }),
  );
  router.get(
    "/open-items",
    read(async (req, res) => {
      const { to } = range(req.query);
      const filter = { postingDate: { $lte: to }, state: { $ne: "unposted" } };
      if (req.query.kind) {
        ensure(
          ["receivable", "payable"].includes(req.query.kind),
          "input.invalid",
        );
        filter.kind = req.query.kind;
      }
      if (req.query.partyId) filter.partyId = objectId(req.query.partyId);
      const items = await Item.find(filter).sort({ dueDate: 1 }).lean();
      const allocations = await Allocation.find({
        allocationDate: { $lte: to },
      }).lean();
      res.json({
        items: items.map((i) => {
          const outstanding = available(
            i.amountMinor,
            allocations.filter((a) => String(a.openItemId) === String(i._id)),
            to,
          );
          const asOf = to === "9999-12-31" ? jakartaDay() : to;
          const days = Math.max(
            0,
            Math.floor((Date.parse(asOf) - Date.parse(i.dueDate)) / 86400000),
          );
          return {
            ...i,
            amount: decimal(i.amountMinor),
            outstanding: decimal(outstanding),
            daysOverdue: days,
            agingBucket: !days
              ? "current"
              : days <= 30
                ? "1-30"
                : days <= 60
                  ? "31-60"
                  : days <= 90
                    ? "61-90"
                    : "90+",
          };
        }),
      });
    }),
  );
  router.get(
    "/payments",
    read(async (req, res) => {
      const { to } = range(req.query);
      const [payments, allocations] = await Promise.all([
        Payment.find({ postingDate: { $lte: to } })
          .sort({ postingDate: -1 })
          .lean(),
        Allocation.find({ allocationDate: { $lte: to } }).lean(),
      ]);
      res.json({
        payments: payments.map((p) => ({
          ...p,
          amount: decimal(p.amountMinor),
          isCanceled: Boolean(p.canceledOn && p.canceledOn <= to),
          unapplied: p.canceledOn && p.canceledOn <= to ? "0.00" : decimal(
            available(
              p.amountMinor,
              allocations.filter((a) => String(a.paymentId) === String(p._id)),
              to,
            ),
          ),
        })),
        allocations: allocations.map((a) => ({
          ...a,
          amount: decimal(allocationNet(a, to)),
        })),
      });
    }),
  );
  router.post(
    "/payments",
    permission("write"),
    mutate(async (req, res) => {
      const { journal, payment } = await createPayment(req.body, req.user._id);
      res.status(201).json({ journal: serializeJournal(journal), payment });
    }),
  );
  router.post(
    "/credit-notes",
    permission("admin"),
    mutate(async (req, res) => {
      const { journal, payment, refundJournal } = await createCreditNote(
        req.body,
        req.user._id,
      );
      res.status(201).json({ journal: serializeJournal(journal), payment, refundJournal: refundJournal ? serializeJournal(refundJournal) : undefined });
    }),
  );
  router.post(
    "/payments/:id/allocations",
    permission("write"),
    mutate(async (req, res) => {
      await allocate(
        objectId(req.params.id),
        req.body.allocations,
        req.body.allocationDate,
        req.user._id,
      );
      res.json({ ok: true });
    }),
  );
  router.get("/payments/:id", read(async (req, res) => {
    const payment = await Payment.findById(objectId(req.params.id)).lean();
    ensure(payment, "record.missing", 404);
    const [journal, items] = await Promise.all([
      Journal.findById(payment.journalId).lean(),
      Item.find({ kind: payment.kind, partyId: payment.partyId, controlAccountId: payment.controlAccountId, state: { $ne: "unposted" } }).sort({ dueDate: 1 }).lean(),
    ]);
    const allocations = await Allocation.find({ $or: [{ paymentId: payment._id }, { openItemId: { $in: items.map((item) => item._id) } }] }).lean();
    res.json({
      payment: { ...payment, amount: decimal(payment.amountMinor), unapplied: payment.canceledOn ? "0.00" : decimal(available(payment.amountMinor, allocations.filter((row) => String(row.paymentId) === String(payment._id)))) },
      journal: serializeJournal(journal),
      items: items.map((item) => {
        const own = allocations.filter((row) => String(row.openItemId) === String(item._id) && String(row.paymentId) === String(payment._id)).reduce((sum, row) => sum + allocationNet(row), 0n);
        const others = allocations.filter((row) => String(row.openItemId) === String(item._id) && String(row.paymentId) !== String(payment._id));
        return { ...item, amount: decimal(item.amountMinor), allocated: decimal(own), available: decimal(available(item.amountMinor, others)) };
      }),
    });
  }));
  router.put("/payments/:id/allocations", permission("write"), mutate(async (req, res) => {
    const payment = await replacePaymentAllocations(objectId(req.params.id), req.body, req.user._id);
    res.json({ payment });
  }));
  router.post("/payments/:id/cancel", permission("admin"), mutate(async (req, res) => {
    const result = await cancelPayment(objectId(req.params.id), req.body, req.user._id);
    res.json({ payment: result.payment, journal: serializeJournal(result.journal) });
  }));
  router.post("/journals/:id/assign-payment", permission("write"), mutate(async (req, res) => {
    const result = await assignJournalAsPayment(objectId(req.params.id), req.body, req.user._id);
    res.json({ payment: result.payment, journal: serializeJournal(result.journal) });
  }));
  router.post("/journals/:id/unpost-source", permission("admin"), mutate(async (req, res) => {
    res.json({ journal: serializeJournal(await unpostSource(objectId(req.params.id), req.body, req.user._id)) });
  }));
};
