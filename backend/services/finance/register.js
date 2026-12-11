const { ensure } = require("./rules");
const { minor, decimal } = require("./money");
const { typedAccount } = require("./business");
async function registerLines(input) {
  ensure(input.accountId !== input.transferAccountId, "register.sameAccount");
  const types = [
    "asset",
    "bank",
    "cash",
    "liability",
    "equity",
    "income",
    "expense",
  ];
  await typedAccount(input.accountId, types);
  await typedAccount(input.transferAccountId, types);
  const debit = minor(input.debit || "0"),
    credit = minor(input.credit || "0");
  ensure(
    (debit > 0n && credit === 0n) || (credit > 0n && debit === 0n),
    "journal.direction",
  );
  return [
    {
      accountId: input.accountId,
      debit: decimal(debit),
      credit: decimal(credit),
      memo: input.memo || "",
    },
    {
      accountId: input.transferAccountId,
      debit: decimal(credit),
      credit: decimal(debit),
      memo: input.memo || "",
    },
  ];
}
module.exports = { registerLines };
