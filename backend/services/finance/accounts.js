const models = require("../../models/Finance");
const { ensure, text } = require("./rules");
const { audit } = require("./ledger");
async function deleteUnusedAccount(id, actorId) {
  const account = await models.FinanceAccount.findById(id).lean();
  ensure(account, "record.missing", 404);
  const references = [
    [models.FinanceAccount, { parentId: id }],
    [models.FinanceJournal, { "lines.accountId": id }],
    [models.FinanceOpenItem, { controlAccountId: id }],
    [models.FinancePayment, { controlAccountId: id }],
    [models.FinanceStatement, { accountId: id }],
    [models.FinanceStatementLine, { accountId: id }],
    [models.FinanceTax, { accountId: id }],
    [models.FinanceBudget, { accountId: id }],
    [models.FinanceSchedule, { "lines.accountId": id }],
  ];
  // Runs inside the shared workflow transaction, serializing deletion with posting/configuration.
  for (const [Model, filter] of references)
    ensure(!(await Model.exists(filter)), "account.inUse", 409);
  await audit(actorId, "account.delete", id, account);
  await models.FinanceAccount.deleteOne({ _id: id });
}
async function updateAccount(id, input, actorId) {
  const fields = ["code", "name", "description", "isActive", "parentId", "isPlaceholder", "isHidden"];
  ensure(
    Object.keys(input).length > 0 &&
      Object.keys(input).every((key) => fields.includes(key)),
    "input.invalid",
  );
  const changes = {};
  for (const [field, max] of [
    ["code", 30],
    ["name", 150],
    ["description", 500],
  ])
    if (Object.hasOwn(input, field))
      changes[field] = text(input[field], max, field !== "description");
  if (Object.hasOwn(input, "isActive")) {
    ensure(typeof input.isActive === "boolean", "input.invalid");
    changes.isActive = input.isActive;
  }
  if(Object.hasOwn(input,"isHidden")){ensure(typeof input.isHidden==="boolean","input.invalid");changes.isHidden=input.isHidden;}
  const account = await models.FinanceAccount.findById(id);
  ensure(account, "record.missing", 404);
  if (changes.isActive === false) {
    ensure(
      !(await models.FinanceAccount.exists({ parentId: id, isActive: true })),
      "account.children",
      409,
    );
    ensure(
      !(await models.FinanceJournal.exists({
        state: "draft",
        deletedAt: null,
        "lines.accountId": id,
      })),
      "account.drafts",
      409,
    );
  }
  if (changes.isActive === true && account.parentId) {
    const parent = await models.FinanceAccount.findById(account.parentId);
    ensure(parent?.isActive, "account.parent", 409);
  }
  if (Object.hasOwn(input,"parentId")) {
    changes.parentId=input.parentId || null;
    if(changes.parentId) {
      const family=t=>["cash","bank","receivable"].includes(t)?"asset":t==="payable"?"liability":t;
      let parent=await models.FinanceAccount.findById(changes.parentId), seen=new Set([String(id)]);
      ensure(parent && parent.isActive && parent.isPlaceholder && family(parent.accountType)===family(account.accountType),"account.parent");
      while(parent) {
        ensure(!seen.has(String(parent._id)),"account.parent");seen.add(String(parent._id));
        parent=parent.parentId?await models.FinanceAccount.findById(parent.parentId):null;
      }
    }
  }
  if(Object.hasOwn(input,"isPlaceholder")) {
    ensure(typeof input.isPlaceholder==="boolean","input.invalid");
    if(input.isPlaceholder && !account.isPlaceholder) {
      for(const [Model,filter] of [[models.FinanceJournal,{"lines.accountId":id}],[models.FinanceSchedule,{"lines.accountId":id}],[models.FinanceOpenItem,{controlAccountId:id}],[models.FinancePayment,{controlAccountId:id}],[models.FinanceTax,{accountId:id}],[models.FinanceStatement,{accountId:id}]]) ensure(!(await Model.exists(filter)),"account.inUse",409);
    }
    if(!input.isPlaceholder) ensure(!(await models.FinanceAccount.exists({parentId:id})),"account.children",409);
    changes.isPlaceholder=input.isPlaceholder;
  }
  const before = Object.fromEntries(
    Object.keys(changes).map((key) => [key, account[key]]),
  );
  // Identity, account family and historical splits remain stable when labels change.
  await audit(
    actorId,
    Object.keys(changes).every((key) => key === "isActive")
      ? "account.active"
      : "account.update",
    id,
    { before, after: changes },
  );
  Object.assign(account, changes);
  await account.save();
  return account;
}
module.exports = { deleteUnusedAccount, updateAccount };
