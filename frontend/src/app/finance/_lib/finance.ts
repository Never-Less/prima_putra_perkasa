export type Account = {
  _id: string;
  code: string;
  name: string;
  description?: string;
  accountType: string;
  parentId?: string;
  isActive: boolean;
  isHidden?: boolean;
  isPlaceholder: boolean;
  currency: string;
};
export type JournalLine = {
  accountId: string;
  debit: string;
  credit: string;
  memo: string;
  reconcileState?: "n" | "c" | "y" | "v";
};
export type Journal = {
  _id: string;
  postingDate: string;
  documentDate: string;
  reference: string;
  description: string;
  state: string;
  sourceType: string;
  sourceId?: string;
  cashFlowCategory?: string;
  taxInvoiceReference?: string;
  lines: JournalLine[];
  reversalOf?: string;
  reversedBy?: string;
  deletedAt?: string | null;
  deletionReason?: string;
  revision?: number;
  isVoided?: boolean;
  voidReason?: string;
};
export type OpenItem = {
  _id: string;
  kind: string;
  partyId: string;
  partyName: string;
  reference: string;
  dueDate: string;
  amount: string;
  outstanding: string;
  daysOverdue: number;
  journalId: string;
  controlAccountId: string;
  agingBucket: string;
};
export type Payment = {
  _id: string;
  kind: string;
  partyId: string;
  partyName: string;
  reference: string;
  postingDate: string;
  amount: string;
  unapplied: string;
  journalId: string;
  controlAccountId: string;
  revision?: number;
  canceledOn?: string;
  cancellationReason?: string;
  refundJournalId?: string;
  creditAmountMinor?: string;
  refundAmountMinor?: string;
  reversalJournalId?: string;
  isCanceled?: boolean;
};
export type ReportRow = {
  accountId: string;
  code: string;
  name: string;
  accountType: string;
  opening: string;
  debit: string;
  credit: string;
  closing: string;
  normalBalance: string;
  totalBalance: string;
};
export type Reports = {
  rows: ReportRow[];
  trialBalance: Record<string, string>;
  profitLoss: Record<string, string>;
  balanceSheet: Record<string, string>;
  cashFlow: Record<string, string>;
};
export type Register = {
  opening: string;
  closing: string;
  rows: {
    journalId: string;
    accountId: string;
    lineIndex: number;
    postingDate: string;
    reference: string;
    description: string;
    debit: string;
    credit: string;
    balance: string;
    state: string;
    transferAccountIds: string[];
    isSplit: boolean;
    isVoided?: boolean;
    reconcileState?: "n" | "c" | "y" | "v";
    reservedByStatementId?: string;
    lines: JournalLine[];
  }[];
};
export type Statement = {
  _id: string;
  accountId: string;
  reference: string;
  from: string;
  to: string;
  state: string;
  mode?: "manual" | "imported";
  openingMinor: string;
  closingMinor: string;
};
export type StatementDetail = {
  statement: Statement;
  lines: {
    _id: string;
    date: string;
    reference: string;
    description: string;
    amount: string;
    journalId?: string;
    lineIndex?: number;
  }[];
  summary: {
    unmatched: number;
    ledgerDifference: string;
    statementDifference: string;
    canReconcile: boolean;
    reconciledBalance: string;
    reconciliationDifference: string;
    outstandingBalance: string;
  };
};
export const accountTypes = [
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
export type Planning = {
  schedules: Schedule[];
  budgets: {
    _id: string;
    month: string;
    accountName: string;
    budget: string;
    actual: string;
    variance: string;
  }[];
  previews: {
    scheduleId: string;
    name: string;
    postingDate: string;
    generated: boolean;
  }[];
};
export type Schedule = { _id: string; name: string; startDate: string; endDate: string; frequency?: string; interval?: number; isActive: boolean; revision?: number };
export const tabs = [
  "dashboard",
  "accounts",
  "journals",
  "receivable",
  "payable",
  "bank",
  "reports",
  "planning",
  "settings",
];
export const queryDefaults = {
  tab: "dashboard",
  q: "",
  state: "",
  aging: "",
  visibility: "active",
  from: "",
  to: "",
  accountId: "",
  includeChildren: "false",
  collapsedAccounts: "",
  page: "1",
  pageSize: "25",
  detail: "",
  returnTo: "",
};
export function jakartaToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (key: string) => parts.find((p) => p.type === key)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}
export function units(value: string) {
  if (!/^-?\d+(\.\d{1,2})?$/.test(value)) throw new Error("money.invalid");
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  return (
    (BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"))) *
    (value.startsWith("-") ? -BigInt(1) : BigInt(1))
  );
}
export function decimal(value: bigint) {
  const absolute = value < BigInt(0) ? -value : value;
  return `${value < BigInt(0) ? "-" : ""}${absolute / BigInt(100)}.${String(absolute % BigInt(100)).padStart(2, "0")}`;
}
export function money(value: string, locale: string) {
  const amount = units(value),
    absolute = amount < BigInt(0) ? -amount : amount;
  return `${amount < BigInt(0) ? "−" : ""}${new Intl.NumberFormat(locale === "en" ? "en-US" : "id-ID").format(absolute / BigInt(100))}${locale === "en" ? "." : ","}${String(absolute % BigInt(100)).padStart(2, "0")}`;
}
export function displayDate(value: string, locale: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "id-ID", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(value + "T00:00:00Z"));
}
export function periodPreset(preset: string, today = jakartaToday()) {
  if (preset === "all") return { from: "", to: "" };
  const [year, month] = today.split("-").map(Number);
  const offset = preset === "lastMonth" ? 1 : 0;
  const start = new Date(Date.UTC(year, month - 1 - offset, 1));
  const end = new Date(Date.UTC(year, month - offset, 0));
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}
export function exportCsv(rows: (string | number)[][], filename: string) {
  const safeCell = (value: string | number) => {
    const text = String(value);
    const safe =
      /^[=+@\t\r]/.test(text) || /^-[^\d]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + rows.map((r) => r.map(safeCell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
