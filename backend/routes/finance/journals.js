const { FinanceJournal: Journal } = require("../../models/Finance");
const {
  createJournal,
  postJournal,
  reverseJournal,
  serializeJournal,
  deleteDraftJournal,
  restoreDraftJournal,
  updateDraftJournal,
} = require("../../services/finance/ledger");
const { typedAccount } = require("../../services/finance/business");
const { ensure, text } = require("../../services/finance/rules");
const { registerLines } = require("../../services/finance/register");
const { recordTransaction } = require("../../services/finance/transactions");
const { read, mutate, permission, objectId, range } = require("./shared");
module.exports = (router) => {
  router.put(
    "/journals/:id",
    permission("admin"),
    mutate(async (req, res) => {
      const journal = await updateDraftJournal(
        objectId(req.params.id),
        req.body,
        req.user._id,
      );
      res.json({ journal: serializeJournal(journal) });
    }),
  );
  router.delete(
    "/journals/:id",
    permission("admin"),
    mutate(async (req, res) => {
      const journal = await deleteDraftJournal(
        objectId(req.params.id),
        req.body,
        req.user._id,
      );
      res.json({ journal: serializeJournal(journal) });
    }),
  );
  router.post(
    "/journals/:id/restore",
    permission("admin"),
    mutate(async (req, res) => {
      const journal = await restoreDraftJournal(
        objectId(req.params.id),
        req.body,
        req.user._id,
      );
      res.json({ journal: serializeJournal(journal) });
    }),
  );
  router.post(
    "/register-entries",
    permission("write"),
    mutate(async (req, res) => {
      ensure(
        req.body.post === undefined || typeof req.body.post === "boolean",
        "input.invalid",
      );
      const lines = await registerLines(req.body);
      const journal = await recordTransaction(
        { ...req.body, lines },
        req.user._id,
      );
      res.status(201).json({ journal: serializeJournal(journal) });
    }),
  );
  router.get(
    "/journals",
    read(async (req, res) => {
      const { from, to } = range(req.query);
      const filter = { postingDate: { $gte: from, $lte: to } };
      ensure(
        !req.query.visibility ||
          ["active", "deleted"].includes(req.query.visibility),
        "input.invalid",
      );
      filter.deletedAt =
        req.query.visibility === "deleted" ? { $ne: null } : null;
      if (req.query.state) {
        ensure(
          ["draft", "posted", "reversed"].includes(req.query.state),
          "input.invalid",
        );
        filter.state = req.query.state;
      }
      if (req.query.accountId)
        filter["lines.accountId"] = objectId(req.query.accountId);
      if (req.query.q) {
        const escaped = text(req.query.q, 100).replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&",
        );
        filter.$or = [
          { reference: { $regex: escaped, $options: "i" } },
          { description: { $regex: escaped, $options: "i" } },
        ];
      }
      const page = Math.floor(
        Math.max(1, Math.min(100000, Number(req.query.page) || 1)),
      );
      const pageSize = Math.max(
        1,
        Math.floor(Math.min(100, Number(req.query.pageSize) || 25)),
      );
      const [journals, total] = await Promise.all([
        Journal.find(filter)
          .sort({ postingDate: -1, _id: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        Journal.countDocuments(filter),
      ]);
      res.json({
        journals: journals.map(serializeJournal),
        total,
        page,
        pageSize,
      });
    }),
  );
  router.get(
    "/journals/:id",
    read(async (req, res) => {
      const journal = await Journal.findById(objectId(req.params.id)).lean();
      ensure(journal, "record.missing", 404);
      res.json({ journal: serializeJournal(journal) });
    }),
  );
  router.post(
    "/journals",
    permission("write"),
    mutate(async (req, res) => {
      // Control account entries must pass through business workflows with party/lot records.
      ensure(
        Array.isArray(req.body.lines) &&
          req.body.lines.length >= 2 &&
          req.body.lines.length <= 200 &&
          req.body.lines.every((line) => line && typeof line === "object"),
        "journal.lines",
      );
      for (const line of req.body.lines || [])
        await typedAccount(line.accountId, [
          "asset",
          "bank",
          "cash",
          "liability",
          "equity",
          "income",
          "expense",
        ]);
      const key = text(req.body.idempotencyKey, 100);
      const journal = await createJournal(req.body, req.user._id, {
        sourceKey: `manual:${key}`,
      });
      res.status(201).json({ journal: serializeJournal(journal) });
    }),
  );
  router.post(
    "/journals/:id/post",
    permission("admin"),
    mutate(async (req, res) => {
      const row = await Journal.findById(objectId(req.params.id)).lean();
      ensure(row && !["invoice", "bill"].includes(row.sourceType), "journal.immutable", 409);
      res.json({
        journal: serializeJournal(
          await postJournal(objectId(req.params.id), req.user._id),
        ),
      });
    }),
  );
  router.post(
    "/journals/:id/reverse",
    permission("admin"),
    mutate(async (req, res) =>
      res.json({
        journal: serializeJournal(
          await reverseJournal(objectId(req.params.id), req.body, req.user._id),
        ),
      }),
    ),
  );
  router.post(
    "/transfers",
    permission("write"),
    mutate(async (req, res) => {
      const input = req.body;
      ensure(input.fromAccountId !== input.toAccountId, "account.invalid");
      await typedAccount(input.fromAccountId, ["cash", "bank"]);
      await typedAccount(input.toAccountId, ["cash", "bank"]);
      const journal = await createJournal(
        {
          ...input,
          lines: [
            {
              accountId: input.fromAccountId,
              debit: "0",
              credit: input.amount,
            },
            { accountId: input.toAccountId, debit: input.amount, credit: "0" },
          ],
        },
        req.user._id,
        {
          sourceKey: `transfer:${text(input.idempotencyKey, 100)}`,
          sourceType: "transfer",
          post: true,
        },
      );
      res.status(201).json({ journal: serializeJournal(journal) });
    }),
  );
};
