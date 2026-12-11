const mongoose = require("mongoose");
const { documentMutation } = require("../../utils/document-mutation");
const { FinanceAccess } = require("../../models/Finance");
const { canFinance, ensure, date } = require("../../services/finance/rules");
async function access(req, res, next) {
  try {
    req.financeAccess = await FinanceAccess.findOne({
      userId: req.user._id,
    }).lean();
    ensure(
      canFinance(req.user, req.financeAccess, "read"),
      "access.denied",
      403,
    );
    next();
  } catch (error) {
    failure(res, error);
  }
}
function permission(action) {
  return (req, res, next) =>
    canFinance(req.user, req.financeAccess, action)
      ? next()
      : failure(res, { status: 403, message: "access.denied" });
}
function failure(res, error) {
  const known = /^[a-z]+\.[a-zA-Z]+$/.test(error.message || "");
  const code =
    error.code === 11000 && error.keyPattern?.code
      ? "account.codeUsed"
      : error.code === 11000
      ? "source.duplicate"
      : error.name === "CastError" ||
          error.name === "ValidationError" ||
          error.name === "StrictModeError"
        ? "input.invalid"
        : known
          ? error.message
          : "server.failed";
  const status =
    error.code === 11000
      ? 409
      : error.status || (code === "server.failed" ? 500 : 400);
  return res.status(status).json({ code, message: code });
}
function read(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      failure(res, error);
    }
  };
}
function mutate(handler) {
  return documentMutation(async (req, res) => {
    try {
      req.body = req.body || {};
      ensure(
        typeof req.body === "object" && !Array.isArray(req.body),
        "input.invalid",
      );
      await handler(req, res);
    } catch (error) {
      if (error?.hasErrorLabel?.("TransientTransactionError")) throw error;
      failure(res, error);
    }
  });
}
function objectId(value) {
  ensure(
    typeof value === "string" && mongoose.isObjectIdOrHexString(value),
    "input.invalid",
  );
  return value;
}
function range(query) {
  const from = query.from ? date(query.from) : "0000-01-01",
    to = query.to ? date(query.to) : "9999-12-31";
  ensure(from <= to, "date.invalid");
  return { from, to };
}
module.exports = { access, permission, read, mutate, objectId, range };
