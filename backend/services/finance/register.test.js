const test = require("node:test");
const assert = require("node:assert/strict");
const models = require("../../models/Finance");
const { registerLines } = require("./register");
const { deleteUnusedAccount, updateAccount } = require("./accounts");
const { validateLines } = require("./rules");
const { register } = require("./reports");
test("register entries: debit/credit directions balance from either account; reject invalid accounts and same-account transfers", async (t) => {
  const accounts = [
    { _id: "expense", accountType: "expense", isActive: true, currency: "IDR" },
    { _id: "bank", accountType: "bank", isActive: true, currency: "IDR" },
    { _id: "ar", accountType: "receivable", isActive: true },
  ];
  t.mock.method(models.FinanceAccount, "findById", async (id) =>
    accounts.find((a) => a._id === id),
  );
  const spend = await registerLines({
    accountId: "expense",
    transferAccountId: "bank",
    debit: "125.50",
  });
  const fromBank = await registerLines({
    accountId: "bank",
    transferAccountId: "expense",
    credit: "125.50",
  });
  assert.deepEqual(spend[0], fromBank[1]);
  assert.deepEqual(spend[1], fromBank[0]);
  const splits = validateLines(spend, accounts);
  const rows = register(
    [{ _id: "j", state: "posted", postingDate: "2026-11-27", lines: splits }],
    "expense",
    "2026-11-01",
    "2026-11-30",
  );
  assert.equal(rows.closing, "125.50");
  assert.deepEqual(rows.rows[0].transferAccountIds, ["bank"]);
  await assert.rejects(
    registerLines({
      accountId: "bank",
      transferAccountId: "bank",
      debit: "10",
    }),
    /register.sameAccount/,
  );
  await assert.rejects(
    registerLines({ accountId: "ar", transferAccountId: "bank", debit: "10" }),
    /account.invalid/,
  );
  await assert.rejects(
    registerLines({
      accountId: "expense",
      transferAccountId: "bank",
      debit: "10",
      credit: "1",
    }),
    /journal.direction/,
  );
  await assert.rejects(
    registerLines({
      accountId: "expense",
      transferAccountId: "bank",
      credit: "-1",
    }),
    /money.invalid/,
  );
});
test("delete unused account is audited and refuses every supported financial reference, including reversed/draft history", async (t) => {
  const references = [
    "FinanceAccount",
    "FinanceJournal",
    "FinanceOpenItem",
    "FinancePayment",
    "FinanceStatement",
    "FinanceStatementLine",
    "FinanceTax",
    "FinanceBudget",
    "FinanceSchedule",
  ];
  let usedBy = "",
    deletes = 0,
    audits = 0;
  t.mock.method(models.FinanceAccount, "findById", () => ({
    lean: async () => ({ _id: "a", name: "Unused" }),
  }));
  for (const name of references)
    t.mock.method(models[name], "exists", async () => usedBy === name);
  t.mock.method(models.FinanceAccount, "deleteOne", async () => {
    deletes++;
  });
  t.mock.method(models.FinanceAudit, "create", async (event) => {
    assert.equal(event.action, "account.delete");
    audits++;
  });
  for (const name of references) {
    usedBy = name;
    await assert.rejects(deleteUnusedAccount("a", "admin"), /account.inUse/);
  }
  assert.equal(deletes, 0);
  assert.equal(audits, 0);
  usedBy = "";
  await deleteUnusedAccount("a", "admin");
  assert.equal(deletes, 1);
  assert.equal(audits, 1);
  t.mock.method(models.FinanceAudit, "create", async () => {
    throw new Error("audit failed");
  });
  await assert.rejects(deleteUnusedAccount("a", "admin"), /audit failed/);
  assert.equal(deletes, 1);
});
test("account edits retain ledger identity and account classification; inactive parents, live drafts and failed audit prevent changes", async (t) => {
  let writes = 0, blocked = false, parentActive = false;
  const events = [];
  const account = { _id: "a", parentId: "p", accountType: "bank", currency: "IDR", name: "Old", code: "1110", description: "", isActive: true,
    save: async () => { writes++; } };
  t.mock.method(models.FinanceAccount, "findById", async (id) => id === "p" ? { isActive: parentActive } : account);
  t.mock.method(models.FinanceAccount, "exists", async () => false);
  t.mock.method(models.FinanceJournal, "exists", async (filter) => {
    assert.equal(filter.deletedAt, null);
    return blocked;
  });
  t.mock.method(models.FinanceAudit, "create", async (event) => events.push(event));
  await updateAccount("a", { name: " Bank operasional ", code: "1120", description: "Rekening utama" }, "admin");
  assert.equal(account.name, "Bank operasional");
  assert.equal(account._id, "a");
  assert.equal(account.parentId, "p");
  assert.equal(account.accountType, "bank");
  assert.equal(account.currency, "IDR");
  assert.equal(events[0].action, "account.update");
  for (const input of [{}, { name: " " }, { accountType: "equity" }, { isActive: "false" }])
    await assert.rejects(updateAccount("a", input, "admin"), /input.invalid/);
  await assert.rejects(updateAccount("a", {parentId:"elsewhere"}, "admin"), /account.parent/);
  assert.equal(writes, 1);
  blocked = true;
  await assert.rejects(updateAccount("a", { isActive: false }, "admin"), /account.drafts/);
  blocked = false;
  await updateAccount("a", { isActive: false }, "admin");
  await assert.rejects(updateAccount("a", { isActive: true }, "admin"), /account.parent/);
  assert.equal(account.isActive, false);
  parentActive = true;
  await updateAccount("a", { isActive: true }, "admin");
  t.mock.method(models.FinanceAudit, "create", async () => { throw new Error("audit failed"); });
  await assert.rejects(updateAccount("a", { name: "Should not save" }, "admin"), /audit failed/);
  assert.equal(account.name, "Bank operasional");
  assert.equal(writes, 3);
});
