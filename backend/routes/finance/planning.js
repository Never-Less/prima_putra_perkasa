const {
  FinanceBudget: Budget,
  FinanceSchedule: Schedule,
  FinanceAccount: Account,
  FinanceJournal: Journal,
} = require("../../models/Finance");
const { typedAccount } = require("../../services/finance/business");
const {
  createJournal,
  serializeJournal,
  audit,
  openPeriod,
} = require("../../services/finance/ledger");
const {
  occurrences,
  distributeAnnual,
} = require("../../services/finance/planning");
const {
  ensure,
  date,
  text,
  validateLines,
  jakartaDay,
} = require("../../services/finance/rules");
const { minor, decimal } = require("../../services/finance/money");
const { read, mutate, permission, objectId } = require("./shared");
module.exports = (router) => {
  router.get(
    "/template-options",
    read(async (_req, res) => {
      const rows = await Journal.find({
        sourceType: "manual",
        isVoided: {$ne:true},
        deletedAt: null,
        state: { $in: ["draft", "posted"] },
      })
        .select("reference description")
        .sort({ _id: -1 })
        .limit(100)
        .lean();
      res.json({
        templates: rows.map((r) => ({
          id: r._id,
          label: `${r.reference} · ${r.description}`,
        })),
      });
    }),
  );
  router.put(
    "/budgets",
    permission("admin"),
    mutate(async (req, res) => {
      const i = req.body;
      await typedAccount(i.accountId, ["income", "expense"]);
      let rows;
      if (i.periodType === "annual") {
        ensure(
          /^\d{4}$/.test(i.year) &&
            Number(i.year) >= 1900 &&
            Number(i.year) <= 9999,
          "date.invalid",
        );
        rows = distributeAnnual(minor(i.amount)).map((amount, index) => ({
          month: `${i.year}-${String(index + 1).padStart(2, "0")}`,
          amount,
        }));
      } else {
        date(`${i.month}-01`);
        rows = [{ month: i.month, amount: minor(i.amount) }];
      }
      for (const row of rows) {
        await openPeriod(`${row.month}-01`);
        const previous = await Budget.findOne({
          month: row.month,
          accountId: i.accountId,
        }).lean();
        const budget = await Budget.findOneAndUpdate(
          { month: row.month, accountId: i.accountId },
          { amountMinor: String(row.amount), changedBy: req.user._id },
          { upsert: true, new: true, runValidators: true },
        );
        await audit(req.user._id, "budget.save", budget._id, {
          previous,
          amountMinor: String(row.amount),
        });
      }
      res.json({ ok: true });
    }),
  );
  router.get(
    "/planning",
    read(async (req, res) => {
      const today = jakartaDay();
      const from = req.query.from || `${today.slice(0, 4)}-01-01`,
        to = req.query.to || `${today.slice(0, 4)}-12-31`;
      date(from);
      date(to);
      ensure(from <= to, "date.invalid");
      const [budgets, schedules, accounts, journals] = await Promise.all([
        Budget.find({ month: { $gte: from.slice(0, 7), $lte: to.slice(0, 7) } })
          .sort({ month: 1 })
          .lean(),
        Schedule.find().lean(),
        Account.find().lean(),
        Journal.find({
          state: { $in: ["posted", "reversed"] },
          deletedAt: null,
          postingDate: {
            $gte: `${from.slice(0, 7)}-01`,
            $lte: `${to.slice(0, 7)}-31`,
          },
        }).lean(),
      ]);
      const rows = budgets.map((b) => {
        const account = accounts.find(
          (a) => String(a._id) === String(b.accountId),
        );
        const actual = journals
          .filter((j) => j.postingDate.startsWith(b.month))
          .reduce(
            (s, j) =>
              s +
              j.lines
                .filter((l) => String(l.accountId) === String(b.accountId))
                .reduce(
                  (v, l) =>
                    v +
                    (account.accountType === "income"
                      ? BigInt(l.creditMinor) - BigInt(l.debitMinor)
                      : BigInt(l.debitMinor) - BigInt(l.creditMinor)),
                  0n,
                ),
            0n,
          );
        return {
          ...b,
          accountName: `${account.code} · ${account.name}`,
          budget: decimal(b.amountMinor),
          actual: decimal(actual),
          variance: decimal(actual - BigInt(b.amountMinor)),
        };
      });
      const previews = schedules
        .filter((s) => s.isActive)
        .flatMap((s) =>
          occurrences(s, from, to).map((postingDate) => ({
            scheduleId: s._id,
            name: s.name,
            postingDate,
            sourceKey: `schedule:${s._id}:${postingDate}`,
          })),
        );
      const existing = new Set(
        (
          await Journal.find({
            sourceKey: { $in: previews.map((p) => p.sourceKey) },
          })
            .select("sourceKey")
            .lean()
        ).map((j) => j.sourceKey),
      );
      res.json({
        budgets: rows,
        schedules,
        previews: previews.map((p) => ({
          ...p,
          generated: existing.has(p.sourceKey),
        })),
      });
    }),
  );
  router.post(
    "/schedules",
    permission("admin"),
    mutate(async (req, res) => {
      const i = req.body;
      date(i.startDate);
      date(i.endDate);
      ensure(i.startDate <= i.endDate, "date.invalid");
      occurrences({ ...i, interval: Number(i.interval || 1) }, i.startDate, i.startDate);
      const template = await Journal.findById(
        objectId(i.templateJournalId),
      ).lean();
      ensure(
        template && !template.isVoided && template.sourceType === "manual" && !template.deletedAt,
        "input.invalid",
      );
      const accounts = await Account.find({
        _id: { $in: template.lines.map((l) => l.accountId) },
      }).lean();
      validateLines(
        template.lines.map((l) => ({
          ...l,
          debit: decimal(l.debitMinor),
          credit: decimal(l.creditMinor),
        })),
        accounts,
      );
      const schedule = await Schedule.create({
        name: text(i.name, 150),
        startDate: i.startDate,
        endDate: i.endDate,
        frequency: i.frequency || "monthly",
        interval: Number(i.interval || 1),
        templateJournalId: template._id,
        lines: template.lines,
        createdBy: req.user._id,
      });
      await audit(req.user._id, "schedule.create", schedule._id);
      res.status(201).json({ schedule });
    }),
  );
  router.post(
    "/schedules/:id/generate",
    permission("write"),
    mutate(async (req, res) => {
      const schedule = await Schedule.findById(objectId(req.params.id)).lean();
      ensure(schedule?.isActive, "record.missing", 404);
      const at = date(req.body.postingDate);
      ensure(occurrences(schedule, at, at).includes(at), "date.invalid");
      await openPeriod(at);
      const journal = await createJournal(
        {
          postingDate: at,
          reference: `REC-${at}`,
          description: schedule.name,
          lines: schedule.lines.map((l) => ({
            ...l,
            debit: decimal(l.debitMinor),
            credit: decimal(l.creditMinor),
          })),
        },
        req.user._id,
        {
          sourceKey: `schedule:${schedule._id}:${at}`,
          sourceSnapshot: { scheduleId: schedule._id },
          sourceType: "manual",
          post: true,
        },
      );
      res.status(201).json({ journal: serializeJournal(journal) });
    }),
  );
  router.put("/schedules/:id", permission("admin"), mutate(async (req, res) => {
    const schedule = await Schedule.findById(objectId(req.params.id));
    ensure(schedule, "record.missing", 404);
    ensure(req.body.revision === (schedule.revision || 0), "journal.stale", 409);
    const { name, startDate, endDate, frequency } = req.body;
    const interval = Number(req.body.interval);
    date(startDate); date(endDate); ensure(startDate <= endDate, "date.invalid");
    occurrences({ startDate, endDate, frequency, interval }, startDate, startDate);
    ensure(typeof req.body.isActive === "boolean", "input.invalid");
    const previous = schedule.toObject();
    Object.assign(schedule, { name: text(name, 150), startDate, endDate, frequency, interval, isActive: req.body.isActive, revision: (schedule.revision || 0) + 1 });
    await schedule.save();
    await audit(req.user._id, "schedule.update", schedule._id, { previous });
    res.json({ schedule });
  }));
};
