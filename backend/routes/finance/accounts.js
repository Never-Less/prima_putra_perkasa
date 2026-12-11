const { FinanceAccount: Account } = require("../../models/Finance");
const { ensure, text, accountTypes } = require("../../services/finance/rules");
const { audit } = require("../../services/finance/ledger");
const { seedAccounts } = require("../../services/finance/seed");
const { deleteUnusedAccount, updateAccount } = require("../../services/finance/accounts");
const { read, mutate, permission, objectId } = require("./shared");
module.exports = (router) => {
  router.delete(
    "/accounts/:id",
    permission("admin"),
    mutate(async (req, res) => {
      await deleteUnusedAccount(objectId(req.params.id), req.user._id);
      res.json({ ok: true });
    }),
  );
  router.get(
    "/accounts",
    read(async (_req, res) =>
      res.json({ accounts: await Account.find().sort({ code: 1 }).lean() }),
    ),
  );
  router.post(
    "/accounts/seed",
    permission("admin"),
    mutate(async (req, res) => {
      const count = await seedAccounts(Account);
      await audit(req.user._id, "accounts.seed", "PPP", { count });
      res.json({ count });
    }),
  );
  router.post(
    "/accounts",
    permission("admin"),
    mutate(async (req, res) => {
      const input = req.body;
      const { signed } = require("../../services/finance/bank");
      const opening = signed(input.openingBalance || "0");
      if (opening !== 0n) {
        ensure(!input.isPlaceholder && ["bank","cash","asset","liability"].includes(input.accountType), "account.invalid");
        require("../../services/finance/rules").date(input.openingDate);
        await require("../../services/finance/business").typedAccount(objectId(input.openingEquityAccountId), ["equity"]);
      }
      ensure(!input.currency || input.currency === "IDR", "account.currency");
      ensure(accountTypes.includes(input.accountType), "account.invalid");
      const parentId = input.parentId ? objectId(input.parentId) : null;
      if (parentId) {
        const parent = await Account.findById(parentId);
        ensure(
          parent && parent.isActive && parent.isPlaceholder,
          "account.parent",
        );
        const family = (type) =>
          ["cash", "bank", "receivable"].includes(type)
            ? "asset"
            : type === "payable"
              ? "liability"
              : type;
        ensure(
          family(parent.accountType) === family(input.accountType),
          "account.parent",
        );
      }
      ensure(
        input.isPlaceholder === undefined ||
          typeof input.isPlaceholder === "boolean",
        "input.invalid",
      );
      const account = await Account.create({
        code: text(input.code, 30),
        name: text(input.name, 150),
        description: text(input.description || "", 500, false),
        accountType: input.accountType,
        parentId,
        isPlaceholder: input.isPlaceholder || false,
        currency: "IDR",
      });
      await audit(
        req.user._id,
        "account.create",
        account._id,
        account.toObject(),
      );
      if (opening !== 0n) {
        const { decimal } = require("../../services/finance/money");
        const debit = (opening > 0n) !== (input.accountType === "liability");
        const value = decimal(opening < 0n ? -opening : opening);
        await require("../../services/finance/transactions").recordTransaction({postingDate:input.openingDate,description:"Opening Balance",idempotencyKey:"opening:"+account._id,lines:[{accountId:String(account._id),debit:debit?value:"0",credit:debit?"0":value},{accountId:input.openingEquityAccountId,debit:debit?"0":value,credit:debit?value:"0"}]},req.user._id);
      }
      res.status(201).json({ account });
    }),
  );
  router.patch(
    "/accounts/:id",
    permission("admin"),
    mutate(async (req, res) => {
      const account = await updateAccount(objectId(req.params.id), req.body, req.user._id);
      res.json({ account });
    }),
  );
};
