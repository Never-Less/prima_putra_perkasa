const router = require("express").Router();
const { requireAuth } = require("../../middlewares/auth");
const { access } = require("./shared");
router.use(requireAuth, access);
for (const register of [
  "accounts",
  "journals",
  "transactions",
  "business",
  "reports",
  "settings",
  "bank",
  "planning",
])
  require(`./${register}`)(router);
module.exports = router;
