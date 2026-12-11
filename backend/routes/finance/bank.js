const {
  FinanceStatement: Statement,
  FinanceStatementLine: Line,
  FinanceJournal: Journal,
} = require("../../models/Finance");
const {
  parseStatement,
  signed,
  matchLine,
  reconciliationSummary,
} = require("../../services/finance/bank");
const { typedAccount } = require("../../services/finance/business");
const { ensure, date, text } = require("../../services/finance/rules");
const { audit, openPeriod } = require("../../services/finance/ledger");
const { decimal } = require("../../services/finance/money");
const { read, mutate, permission, objectId } = require("./shared");
const { clearSplit, saveSelections, markReconciled, reopenStatement, recordUnmatchedLine, discardStatement } = require("../../services/finance/reconciliation");
const { serializeJournal } = require("../../services/finance/ledger");
async function summary(statement, lines) {
  const journals = await Journal.find({
    state: { $in: ["posted", "reversed"] },
          deletedAt: null,
    postingDate: { $lte: statement.to },
    "lines.accountId": statement.accountId,
  }).lean();
  const balance = journals.reduce(
    (s, j) =>
      s +
      j.lines
        .filter((l) => String(l.accountId) === String(statement.accountId))
        .reduce((v, l) => v + BigInt(l.debitMinor) - BigInt(l.creditMinor), 0n),
    0n,
  );
  return reconciliationSummary(statement, lines, balance);
}
module.exports = (router) => {
  router.post("/statements/preview", permission("write"), read(async (req, res) => {
    const input = req.body || {};
    await typedAccount(objectId(input.accountId), ["bank", "cash"]);
    date(input.from); date(input.to); ensure(input.from <= input.to, "date.invalid");
    const lines = parseStatement(input.csv, input.accountId);
    ensure(lines.every((line) => line.date >= input.from && line.date <= input.to), "date.invalid");
    const previous = await Statement.findOne({ accountId: input.accountId, state: "reconciled", to: { $lt: input.from } }).sort({ to: -1 }).lean();
    ensure(signed(input.opening) === BigInt(previous?.closingMinor || "0"), "bank.total");
    const duplicates = await Line.find({ fingerprint: { $in: lines.map((line) => line.fingerprint) } }).select("fingerprint").lean();
    const difference = signed(input.opening) + lines.reduce((sum, line) => sum + BigInt(line.signedMinor), 0n) - signed(input.closing);
    res.json({ duplicateCount: duplicates.length, difference: decimal(difference), lines: lines.map((line) => ({ ...line, amount: decimal(line.signedMinor) })) });
  }));
  router.get(
    "/statements",
    read(async (_req, res) =>
      res.json({ statements: await Statement.find().sort({ to: -1 }).lean() }),
    ),
  );
  router.get(
    "/statements/:id",
    read(async (req, res) => {
      const statement = await Statement.findById(
        objectId(req.params.id),
      ).lean();
      ensure(statement, "record.missing", 404);
      const lines = await Line.find({ statementId: statement._id }).lean();
      res.json({
        statement,
        lines: lines.map((l) => ({ ...l, amount: decimal(l.signedMinor) })),
        summary: await summary(statement, lines),
      });
    }),
  );
  router.post(
    "/statements",
    permission("write"),
    mutate(async (req, res) => {
      const i = req.body;
      ensure(!i.mode || ["manual", "imported"].includes(i.mode), "input.invalid");
      await typedAccount(i.accountId, ["bank", "cash"]);
      date(i.from);
      date(i.to);
      ensure(i.from <= i.to, "date.invalid");
      const lines = i.mode === "manual" ? [] : parseStatement(i.csv, i.accountId);
      ensure(
        lines.every((l) => l.date >= i.from && l.date <= i.to),
        "date.invalid",
      );
      const opening = signed(i.opening),
        closing = signed(i.closing);
      const previous = await Statement.findOne({ accountId: i.accountId, state: "reconciled", to: { $lt: i.from } }).sort({ to: -1 }).lean();
      ensure(opening === BigInt(previous?.closingMinor || "0"), "bank.total");
      ensure(!(await Statement.exists({ accountId: i.accountId, state: "reconciled", to: { $gte: i.from } })), "bank.closed", 409);
      ensure(
        i.mode === "manual" || opening + lines.reduce((s, l) => s + BigInt(l.signedMinor), 0n) ===
          closing,
        "bank.total",
      );
      // Overlapping statements are ambiguous; require disjoint normalized imports.
      ensure(
        !(await Statement.exists({
          accountId: i.accountId,
          from: { $lte: i.to },
          to: { $gte: i.from },
        })),
        "source.duplicate",
        409,
      );
      const statement = await Statement.create({
        accountId: i.accountId,
        reference: text(i.reference, 100),
        from: i.from,
        to: i.to,
        openingMinor: String(opening),
        closingMinor: String(closing),
        mode: i.mode || "imported",
        createdBy: req.user._id,
      });
      if (lines.length) await Line.create(
        lines.map((l) => ({
          ...l,
          statementId: statement._id,
          accountId: i.accountId,
        })),
      );
      await audit(req.user._id, "bank.import", statement._id, {
        count: lines.length,
      });
      res.status(201).json({ statement });
    }),
  );
  router.post(
    "/statement-lines/:id/match",
    permission("write"),
    mutate(async (req, res) => {
      const line = await Line.findById(objectId(req.params.id));
      ensure(line && !line.journalId, "bank.match");
      const statement = await Statement.findById(line.statementId);
      ensure(statement.state === "draft" && statement.mode !== "manual", "journal.immutable", 409);
      const journal = await Journal.findById(objectId(req.body.journalId));
      ensure(journal, "record.missing", 404);
      ensure(
        Number.isInteger(req.body.lineIndex) &&
          journal.postingDate <= statement.to,
        "bank.match",
      );
      matchLine(line, journal, req.body.lineIndex);
      line.journalId = journal._id;
      line.lineIndex = req.body.lineIndex;
      line.matchKey = `${journal._id}:${req.body.lineIndex}`;
      await line.save();
      await audit(req.user._id, "bank.match", line._id, {
        matchKey: line.matchKey,
      });
      res.json({ ok: true });
    }),
  );
  router.post(
    "/statements/:id/reconcile",
    permission("admin"),
    mutate(async (req, res) => {
      const statement = await Statement.findById(objectId(req.params.id));
      ensure(statement && statement.state === "draft", "bank.match");
      await openPeriod(statement.to);
      ensure(!(await Statement.exists({ accountId: statement.accountId, state: "draft", to: { $lt: statement.from } })), "bank.reconcileOrder", 409);
      const lines = await Line.find({ statementId: statement._id }).lean();
      ensure(
        (await summary(statement, lines)).canReconcile,
        "bank.difference",
        409,
      );
      const previous = await Statement.findOne({
        accountId: statement.accountId,
        state: "reconciled",
        to: { $lt: statement.from },
      })
        .sort({ to: -1 })
        .lean();
      ensure(BigInt(previous?.closingMinor || "0") === BigInt(statement.openingMinor), "bank.total");
      statement.state = "reconciled";
      await markReconciled(statement, lines, "y");
      statement.reconciledBy = req.user._id;
      await statement.save();
      await audit(req.user._id, "bank.reconcile", statement._id, {
        closing: statement.closingMinor,
      });
      res.json({ statement });
    }),
  );
  router.post(
    "/statement-lines/:id/unmatch",
    permission("write"),
    mutate(async (req, res) => {
      const line = await Line.findById(objectId(req.params.id));
      ensure(line, "record.missing", 404);
      const statement = await Statement.findById(line.statementId);
      ensure(statement?.state === "draft" && statement.mode !== "manual", "journal.immutable", 409);
      line.journalId = undefined;
      line.lineIndex = undefined;
      line.matchKey = undefined;
      await line.save();
      await audit(req.user._id, "bank.unmatch", line._id);
      res.json({ ok: true });
    }),
  );
  router.put("/statements/:id/selections", permission("write"), mutate(async (req, res) => {
    await saveSelections(objectId(req.params.id), req.body.selections, req.user._id);
    res.json({ ok: true });
  }));
  router.post("/statements/:id/reopen", permission("admin"), mutate(async (req, res) => {
    await reopenStatement(objectId(req.params.id), req.body.reason, req.user._id);
    res.json({ ok: true });
  }));
  router.post("/statement-lines/:id/record", permission("write"), mutate(async (req, res) => {
    res.json({ journal: serializeJournal(await recordUnmatchedLine(objectId(req.params.id), req.body, req.user._id)) });
  }));
  router.patch("/journals/:id/lines/:index/clear", permission("write"), mutate(async (req, res) => {
    await clearSplit(objectId(req.params.id), Number(req.params.index), req.body.state, req.user._id);
    res.json({ ok: true });
  }));
  router.delete("/statements/:id", permission("write"), mutate(async (req, res) => {
    await discardStatement(objectId(req.params.id), req.body.reason, req.user._id);
    res.json({ ok: true });
  }));
};
