const test = require("node:test");
const assert = require("node:assert/strict");
const { buildReports, register, accountScope } = require("./reports");
const accounts = [
  { _id: "asset", accountType: "asset", isPlaceholder: true },
  { _id: "current", parentId: "asset", accountType: "asset", isPlaceholder: true },
  { _id: "bank", parentId: "current", accountType: "bank" },
  { _id: "cash", parentId: "current", accountType: "cash" },
  { _id: "equity", accountType: "equity", isPlaceholder: true },
  { _id: "capital", parentId: "equity", accountType: "equity" },
];
const journal = (_id, postingDate, lines, state = "posted") => ({
  _id, postingDate, state,
  lines: lines.map(([accountId, debitMinor, creditMinor, memo = ""]) => ({ accountId, debitMinor, creditMinor, memo })),
});
const journals = [
  journal("a", "2026-10-31", [["bank", "3386648459", "0"], ["capital", "0", "3386648459"]]),
  journal("b", "2026-11-02", [["bank", "0", "120050"], ["cash", "100000", "0", "Cash withdrawal"], ["cash", "20050", "0", "Second split"]]),
  journal("c", "2026-11-03", [["bank", "900719925474099301", "0"], ["capital", "0", "900719925474099301"]], "draft"),
  journal("d", "2026-12-01", [["bank", "0", "10000"], ["capital", "10000", "0"]]),
];
test("chart includes descendants and contra balances without double counting trial balance or financial statements", () => {
  const result = buildReports(accounts, journals, "2026-11-01", "2026-11-30");
  const row = (id) => result.rows.find((r) => r.accountId === id);
  assert.equal(row("asset").normalBalance, "0.00");
  assert.equal(row("asset").totalBalance, "33866484.59");
  assert.equal(row("current").totalBalance, "33866484.59");
  assert.equal(row("bank").totalBalance, "33865284.09");
  assert.equal(row("equity").totalBalance, "33866484.59");
  assert.equal(result.trialBalance.debit, "33866484.59");
  assert.equal(result.trialBalance.credit, "33866484.59");
  assert.equal(result.balanceSheet.assets, "33866484.59");
  assert.equal(result.balanceSheet.difference, "0.00");
  assert.equal(result.cashFlow.netChange, "0.00");
  const exact = buildReports(accounts, [journal("huge", "2026-11-01", [["bank", "900719925474099301", "0"], ["capital", "0", "900719925474099301"]])]);
  assert.equal(exact.rows.find((r) => r.accountId === "asset").totalBalance, "9007199254740993.01");
  const contra = buildReports(accounts, [journal("contra", "2026-11-01", [["bank", "0", "51"], ["capital", "51", "0"]])]);
  assert.equal(contra.rows.find((r) => r.accountId === "asset").totalBalance, "-0.51");
});
test("subaccount register retains every split, opening balance and exact closing; internal transfers net to zero", () => {
  assert.deepEqual(accountScope(accounts, "asset"), ["asset"]);
  const ids = accountScope([...accounts].reverse(), "asset", true);
  assert.deepEqual([...ids].sort(), ["asset", "bank", "cash", "current"]);
  const result = register(journals, "asset", "2026-11-01", "2026-11-30", ids);
  assert.equal(result.opening, "33866484.59");
  assert.equal(result.closing, "33866484.59");
  assert.equal(result.rows.length, 3);
  assert.deepEqual(result.rows.map((r) => r.accountId), ["bank", "cash", "cash"]);
  assert.equal(result.rows[0].balance, "33865284.09");
  assert.equal(result.rows[2].balance, result.closing);
  assert.equal(result.rows[0].lines.length, 3);
  assert.equal(result.rows[0].lines[1].memo, "Cash withdrawal");
  assert.equal(result.rows[0].lines[1].debit, "1000.00");
  assert.equal(register(journals, "bank", "2026-11-01", "2026-11-30").closing, "33865284.09");
  assert.throws(() => accountScope(accounts, "missing", true), /record.missing/);
});
test("malformed cyclic hierarchies fail instead of hanging or returning misleading totals", () => {
  assert.throws(() => buildReports([
    { _id: "a", parentId: "b", accountType: "asset" },
    { _id: "b", parentId: "a", accountType: "asset" },
  ], []), /account.parent/);
});
