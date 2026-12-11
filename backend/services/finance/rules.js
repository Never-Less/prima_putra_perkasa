const { minor } = require("./money");
const accountTypes = [
  "asset",
  "bank",
  "cash",
  "receivable",
  "liability",
  "payable",
  "equity",
  "income",
  "expense",
];
const debitTypes = ["asset", "bank", "cash", "receivable", "expense"];
function jakartaDay(value = new Date()) {
  const parsed = new Date(value);
  ensure(!Number.isNaN(parsed.getTime()), "date.invalid");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);
  return ["year", "month", "day"]
    .map((key) => parts.find((part) => part.type === key).value)
    .join("-");
}
function ensure(condition, code, status = 400) {
  if (!condition) {
    const error = new Error(code);
    error.status = status;
    throw error;
  }
}
function date(value) {
  ensure(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
    "date.invalid",
  );
  return value;
}
function text(value, max = 200, required = true) {
  ensure(
    typeof value === "string" &&
      value.length <= max &&
      (!required || value.trim()),
    "input.invalid",
  );
  return value.trim();
}
function validateLines(lines, accounts, currency = "IDR") {
  ensure(
    Array.isArray(lines) && lines.length >= 2 && lines.length <= 200,
    "journal.lines",
  );
  const normalized = lines.map((line) => {
    const account = accounts.find(
      (a) => String(a._id) === String(line.accountId),
    );
    ensure(
      account &&
        account.isActive &&
        !account.isPlaceholder &&
        account.currency === currency,
      "account.invalid",
    );
    const d = minor(line.debit || "0"),
      c = minor(line.credit || "0");
    ensure((d > 0n && c === 0n) || (c > 0n && d === 0n), "journal.direction");
    return {
      accountId: account._id,
      debitMinor: String(d),
      creditMinor: String(c),
      memo: text(line.memo || "", 500, false),
    };
  });
  assertBalancedSplits(normalized);
  return normalized;
}
function assertBalancedSplits(lines) {
  ensure(
    Array.isArray(lines) && lines.length >= 2 && lines.length <= 200,
    "journal.lines",
  );
  let debit = 0n,
    credit = 0n;
  const ids = new Set();
  for (const line of lines) {
    ensure(
      line &&
        line.accountId &&
        typeof line.debitMinor === "string" &&
        typeof line.creditMinor === "string" &&
        /^\d+$/.test(line.debitMinor) &&
        /^\d+$/.test(line.creditMinor),
      "money.invalid",
    );
    const d = BigInt(line.debitMinor),
      c = BigInt(line.creditMinor);
    ensure((d > 0n && c === 0n) || (c > 0n && d === 0n), "journal.direction");
    debit += d;
    credit += c;
    ids.add(String(line.accountId));
  }
  ensure(ids.size >= 2, "journal.accounts");
  ensure(debit > 0n && debit === credit, "journal.unbalanced");
}
function canFinance(user, membership, action) {
  const role = user?.role === "admin" ? "admin" : membership?.financeRole;
  return action === "read"
    ? ["admin", "staff", "viewer"].includes(role)
    : action === "write"
      ? ["admin", "staff"].includes(role)
      : role === "admin";
}
module.exports = {
  accountTypes,
  debitTypes,
  ensure,
  date,
  text,
  validateLines,
  assertBalancedSplits,
  canFinance,
  jakartaDay,
};
