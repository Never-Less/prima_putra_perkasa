const { User } = require("../../models/User");
const {
  FinancePeriod: Period,
  FinanceAccess: Access,
  FinanceAudit: Audit,
  FinanceTax: Tax,
} = require("../../models/Finance");
const {
  canFinance,
  ensure,
  date,
  text,
} = require("../../services/finance/rules");
const { taxAmount, decimal } = require("../../services/finance/money");
const { typedAccount } = require("../../services/finance/business");
const { audit } = require("../../services/finance/ledger");
const { read, mutate, permission, objectId } = require("./shared");
module.exports = (router) => {
  router.get(
    "/user-options",
    permission("admin"),
    read(async (_req, res) => {
      const users = await User.find({ role: "staff" })
        .select("username")
        .sort({ username: 1 })
        .lean();
      res.json({ users: users.map((u) => ({ id: u._id, label: u.username })) });
    }),
  );
  router.get("/access", (req, res) =>
    res.json({
      canWrite: canFinance(req.user, req.financeAccess, "write"),
      canAdmin: canFinance(req.user, req.financeAccess, "admin"),
      entity: "PPP",
      currency: "IDR",
      timeZone: "Asia/Jakarta",
    }),
  );
  router.get(
    "/periods",
    read(async (_req, res) =>
      res.json({ periods: await Period.find().sort({ month: -1 }).lean() }),
    ),
  );
  router.put(
    "/periods/:month",
    permission("admin"),
    mutate(async (req, res) => {
      ensure(
        /^\d{4}-(0[1-9]|1[0-2])$/.test(req.params.month) &&
          typeof req.body.isLocked === "boolean",
        "input.invalid",
      );
      const period = await Period.findOneAndUpdate(
        { month: req.params.month },
        {
          $set: {
            isLocked: req.body.isLocked,
            reason: text(req.body.reason, 500),
            changedBy: req.user._id,
          },
        },
        { upsert: true, new: true, runValidators: true },
      );
      await audit(req.user._id, "period.change", period._id, period.toObject());
      res.json({ period });
    }),
  );
  router.put(
    "/access/:userId",
    permission("admin"),
    mutate(async (req, res) => {
      const userId = objectId(req.params.userId);
      ensure(await User.exists({ _id: userId }), "record.missing", 404);
      ensure(
        ["staff", "viewer"].includes(req.body.financeRole),
        "input.invalid",
      );
      await Access.findOneAndUpdate(
        { userId },
        { financeRole: req.body.financeRole },
        { upsert: true, runValidators: true },
      );
      await audit(req.user._id, "access.grant", userId, {
        financeRole: req.body.financeRole,
      });
      res.json({ ok: true });
    }),
  );
  router.delete(
    "/access/:userId",
    permission("admin"),
    mutate(async (req, res) => {
      const userId = objectId(req.params.userId);
      await Access.deleteOne({ userId });
      await audit(req.user._id, "access.revoke", userId);
      res.json({ ok: true });
    }),
  );
  router.get(
    "/audit",
    permission("admin"),
    read(async (_req, res) =>
      res.json({
        events: await Audit.find().sort({ _id: -1 }).limit(100).lean(),
      }),
    ),
  );
  router.get(
    "/taxes",
    read(async (_req, res) =>
      res.json({ taxes: await Tax.find().sort({ effectiveFrom: -1 }).lean() }),
    ),
  );
  router.post(
    "/taxes",
    permission("admin"),
    mutate(async (req, res) => {
      const i = req.body;
      taxAmount("100.00", i);
      date(i.effectiveFrom);
      date(i.effectiveTo);
      ensure(
        i.effectiveFrom <= i.effectiveTo && typeof i.inclusive === "boolean",
        "tax.invalid",
      );
      await typedAccount(i.accountId, ["asset", "liability"]);
      const tax = await Tax.create({
        name: text(i.name, 150),
        rate: i.rate,
        baseNumerator: i.baseNumerator,
        baseDenominator: i.baseDenominator,
        inclusive: i.inclusive,
        rounding: i.rounding,
        effectiveFrom: i.effectiveFrom,
        effectiveTo: i.effectiveTo,
        accountId: i.accountId,
      });
      await audit(req.user._id, "tax.create", tax._id, tax.toObject());
      res.status(201).json({ tax });
    }),
  );
  router.post(
    "/taxes/:id/preview",
    read(async (req, res) => {
      const tax = await Tax.findById(objectId(req.params.id)).lean();
      ensure(tax, "record.missing", 404);
      const at = date(req.body.documentDate);
      ensure(at >= tax.effectiveFrom && at <= tax.effectiveTo, "tax.effective");
      res.json({ taxAmount: decimal(taxAmount(req.body.amount, tax)), tax });
    }),
  );
};
