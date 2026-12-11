const { voidTransaction, recordTransaction, editTransaction, duplicateTransaction, archiveTransaction } = require("../../services/finance/transactions");
const { serializeJournal } = require("../../services/finance/ledger");
const { canFinance } = require("../../services/finance/rules");
const { mutate, read, permission, objectId } = require("./shared");
const { FinanceAudit: Audit } = require("../../models/Finance");
module.exports = (router) => {
  const admin = (req) => canFinance(req.user, req.financeAccess, "admin");
  for (const action of ["void","unvoid"]) router.post("/transactions/:id/"+action, permission("write"), mutate(async(req,res)=>{
    res.json({journal:serializeJournal(await voidTransaction(objectId(req.params.id),req.body,req.user._id,admin(req),action==="unvoid"))});
  }));
  router.get("/transactions/:id/history", read(async (req, res) => {
    res.json({ events: await Audit.find({ recordId: objectId(req.params.id) }).sort({ createdAt: -1, _id: -1 }).limit(100).lean() });
  }));
  router.post("/transactions", permission("write"), mutate(async (req, res) => {
    res.status(201).json({ journal: serializeJournal(await recordTransaction(req.body, req.user._id)) });
  }));
  router.put("/transactions/:id", permission("write"), mutate(async (req, res) => {
    res.json({ journal: serializeJournal(await editTransaction(objectId(req.params.id), req.body, req.user._id, admin(req))) });
  }));
  router.post("/transactions/:id/duplicate", permission("write"), mutate(async (req, res) => {
    res.status(201).json({ journal: serializeJournal(await duplicateTransaction(objectId(req.params.id), req.body, req.user._id)) });
  }));
  router.delete("/transactions/:id", permission("write"), mutate(async (req, res) => {
    res.json({ journal: serializeJournal(await archiveTransaction(objectId(req.params.id), req.body, req.user._id, admin(req))) });
  }));
  router.post("/transactions/:id/restore", permission("write"), mutate(async (req, res) => {
    res.json({ journal: serializeJournal(await archiveTransaction(objectId(req.params.id), req.body, req.user._id, admin(req), true)) });
  }));
};
