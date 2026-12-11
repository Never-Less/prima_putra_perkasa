const { debitTypes, ensure } = require("./rules");
const { decimal } = require("./money");
function buildReports(
  accounts,
  journals,
  from = "0000-01-01",
  to = "9999-12-31",
) {
  const balances = new Map(
    accounts.map((a) => [
      String(a._id),
      { opening: 0n, debit: 0n, credit: 0n },
    ]),
  );
  const cashAccounts = new Set(
    accounts
      .filter((a) => ["bank", "cash"].includes(a.accountType))
      .map((a) => String(a._id)),
  );
  const cashFlows = {
    operating: 0n,
    investing: 0n,
    financing: 0n,
    unclassified: 0n,
  };
  let openingCash = 0n;
  for (const journal of journals) {
    if (
      journal.deletedAt || !["posted", "reversed"].includes(journal.state) ||
      journal.postingDate > to
    )
      continue;
    for (const line of journal.lines) {
      const value = balances.get(String(line.accountId));
      if (!value) throw new Error("account.invalid");
      const d = BigInt(line.debitMinor),
        c = BigInt(line.creditMinor);
      if (journal.postingDate < from) value.opening += d - c;
      else {
        value.debit += d;
        value.credit += c;
      }
      if (cashAccounts.has(String(line.accountId))) {
        if (journal.postingDate < from) openingCash += d - c;
        else cashFlows[journal.cashFlowCategory || "unclassified"] += d - c;
      }
    }
  }
  let debit = 0n,
    credit = 0n,
    assets = 0n,
    liabilities = 0n,
    equity = 0n,
    income = 0n,
    expense = 0n,
    retained = 0n;
  const rows = accounts.map((a) => {
    const v = balances.get(String(a._id));
    const closing = v.opening + v.debit - v.credit;
    debit += closing > 0n ? closing : 0n;
    credit += closing < 0n ? -closing : 0n;
    if (["asset", "bank", "cash", "receivable"].includes(a.accountType))
      assets += closing;
    if (["liability", "payable"].includes(a.accountType))
      liabilities -= closing;
    if (a.accountType === "equity") equity -= closing;
    if (a.accountType === "income") {
      income += v.credit - v.debit;
      retained -= v.opening;
    }
    if (a.accountType === "expense") {
      expense += v.debit - v.credit;
      retained -= v.opening;
    }
    return {
      accountId: String(a._id),
      code: a.code,
      name: a.name,
      accountType: a.accountType,
      parentId: a.parentId,
      opening: decimal(v.opening),
      debit: decimal(v.debit),
      credit: decimal(v.credit),
      closing: decimal(closing),
      normalBalance: decimal(
        debitTypes.includes(a.accountType) ? closing : -closing,
      ),
    };
  });
  const profit = income - expense;
  // Keep direct balances for reports; only the chart total includes descendants.
  // Walk each ancestry once per account so mixed posting/group hierarchies also work.
  const byId = new Map(accounts.map((a) => [String(a._id), a]));
  const totals = new Map(rows.map((r) => [r.accountId, BigInt(0)]));
  for (const row of rows) {
    const value = balances.get(row.accountId);
    const closing = value.opening + value.debit - value.credit;
    let id = row.accountId;
    const visited = new Set();
    while (byId.has(id)) {
      ensure(!visited.has(id), "account.parent");
      visited.add(id);
      totals.set(id, totals.get(id) + closing);
      id = String(byId.get(id).parentId || "");
    }
  }
  for (const row of rows)
    row.totalBalance = decimal(
      debitTypes.includes(row.accountType)
        ? totals.get(row.accountId)
        : -totals.get(row.accountId),
    );
  const netChange = Object.values(cashFlows).reduce((s, v) => s + v, 0n);
  const closingCash = accounts
    .filter((a) => cashAccounts.has(String(a._id)))
    .reduce((s, a) => {
      const v = balances.get(String(a._id));
      return s + v.opening + v.debit - v.credit;
    }, 0n);
  return {
    rows,
    trialBalance: {
      debit: decimal(debit),
      credit: decimal(credit),
      difference: decimal(debit - credit),
    },
    profitLoss: {
      income: decimal(income),
      expense: decimal(expense),
      profit: decimal(profit),
    },
    balanceSheet: {
      assets: decimal(assets),
      liabilities: decimal(liabilities),
      equity: decimal(equity),
      retainedEarnings: decimal(retained),
      currentProfit: decimal(profit),
      difference: decimal(assets - liabilities - equity - retained - profit),
    },
    cashFlow: {
      opening: decimal(openingCash),
      ...Object.fromEntries(
        Object.entries(cashFlows).map(([k, v]) => [k, decimal(v)]),
      ),
      netChange: decimal(netChange),
      closing: decimal(closingCash),
      difference: decimal(openingCash + netChange - closingCash),
    },
  };
}
function accountScope(accounts, accountId, includeChildren = false) {
  ensure(accounts.some((a) => String(a._id) === String(accountId)), "record.missing", 404);
  const ids = new Set([String(accountId)]);
  if (includeChildren) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const account of accounts)
        if (ids.has(String(account.parentId)) && !ids.has(String(account._id))) {
          ids.add(String(account._id));
          changed = true;
        }
    }
  }
  return [...ids];
}
function register(journals, accountId, from, to, accountIds = [accountId]) {
  const selected = new Set(accountIds.map(String));
  let balance = 0n,
    opening = 0n;
  const rows = [];
  const sorted = journals
    .filter(
      (j) => !j.deletedAt && ["posted", "reversed"].includes(j.state) && j.postingDate <= to,
    )
    .sort(
      (a, b) =>
        a.postingDate.localeCompare(b.postingDate) ||
        String(a._id).localeCompare(String(b._id)),
    );
  for (const j of sorted)
    for (const [index, line] of j.lines.entries()) {
      if (!selected.has(String(line.accountId))) continue;
      balance += BigInt(line.debitMinor) - BigInt(line.creditMinor);
      if (j.postingDate < from) opening = balance;
      else
        rows.push({
          journalId: j._id,
          accountId: String(line.accountId),
          lineIndex: index,
          postingDate: j.postingDate,
          reference: j.reference,
          description: j.description,
          sourceType: j.sourceType,
          sourceId: j.sourceId,
          memo: line.memo,
          debit: decimal(line.debitMinor),
          credit: decimal(line.creditMinor),
          balance: decimal(balance),
          state: j.state,
          isVoided: Boolean(j.isVoided),
          reconcileState: line.reconcileState || "n",
          reconcileDate: line.reconcileDate || "",
          transferAccountIds: [
            ...new Set(
              j.lines
                .filter((_l, i) => i !== index)
                .map((l) => String(l.accountId)),
            ),
          ],
          isSplit: j.lines.length > 2,
          lines: j.lines.map((split) => ({
            accountId: String(split.accountId),
            debit: decimal(split.debitMinor),
            credit: decimal(split.creditMinor),
            memo: split.memo || "",
          })),
        });
    }
  return { opening: decimal(opening), closing: decimal(balance), rows };
}
module.exports = { buildReports, register, accountScope };
