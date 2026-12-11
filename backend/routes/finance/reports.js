const {
  FinanceAccount: Account,
  FinanceJournal: Journal,
  FinanceStatement: Statement,
  FinanceStatementLine: StatementLine,
} = require("../../models/Finance");
const { buildReports, register, accountScope } = require("../../services/finance/reports");
const { ensure } = require("../../services/finance/rules");
const { read, objectId, range } = require("./shared");
module.exports = (router) => {
  router.get(
    "/reports",
    read(async (req, res) => {
      const { from, to } = range(req.query);
      const [accounts, journals] = await Promise.all([
        Account.find().sort({ code: 1 }).lean(),
        Journal.find({
          state: { $in: ["posted", "reversed"] },
          deletedAt: null,
          postingDate: { $lte: to },
        }).lean(),
      ]);
      res.json({ from, to, ...buildReports(accounts, journals, from, to) });
    }),
  );
  router.get(
    "/register/:id",
    read(async (req, res) => {
      const id = objectId(req.params.id),
        { from, to } = range(req.query);
      ensure([undefined, "false", "true"].includes(req.query.includeChildren), "input.invalid");
      const accounts = await Account.find().select("_id parentId").lean();
      const ids = accountScope(accounts, id, req.query.includeChildren === "true");
      const journals = await Journal.find({
        "lines.accountId": { $in: ids },
        state: { $in: ["posted", "reversed"] },
          deletedAt: null,
        postingDate: { $lte: to },
      }).lean();
      const result = register(journals, id, from, to, ids);
      const matched = await StatementLine.find({ journalId: { $in: journals.map((journal) => journal._id) } }).lean();
      const statements = await Statement.find({ _id: { $in: [...new Set(matched.map((line) => String(line.statementId)))] } }).lean();
      for (const row of result.rows) {
        const match = matched.find((line) => String(line.journalId) === String(row.journalId) && line.lineIndex === row.lineIndex);
        if (match) {
          const owner = statements.find((statement) => String(statement._id) === String(match.statementId));
          row.reconcileState = owner?.state === "reconciled" ? "y" : "c";
          row.reservedByStatementId = String(match.statementId);
        }
      }
      res.json(result);
    }),
  );
};
