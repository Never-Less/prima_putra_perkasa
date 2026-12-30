"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { BookOpen, Download, Plus, RefreshCw, X, Landmark, Pencil, Trash2, Power, Archive, ChevronRight, FileText } from "lucide-react";
import { AppDateInput } from "../_components/app-date-input";
import { ApiLoadingState, LoadingSpinner } from "../_components/api-loading-state";
import { useI18n } from "../_i18n/provider";
import { readPersistentQueryValues } from "../_hooks/use-persistent-query-values";
import { useDialogFocus } from "../_hooks/use-dialog-focus";
import { buildListQueryString } from "../_lib/pagination";
import { safePageReturn } from "../_lib/return-url";
import { dataProvider } from "../_lib/admin-data";
import { ApiRequestError } from "../_lib/api-client";
import { ActionForm } from "./_components/action-form";
import { LedgerTable } from "./_components/ledger-table";
import { JournalActions } from "./_components/journal-actions";
import { PaymentDetail } from "./_components/payment-detail";
import { BankReconciliation } from "./_components/bank-reconciliation";
import { TransactionTools } from "./_components/transaction-tools";
import { ScheduleEditor } from "./_components/schedule-editor";
import { PartyStatement } from "./_components/party-statement";
import { FinanceOverview } from "./_components/finance-overview";
import { FinanceNavigation } from "./_components/finance-navigation";
import { FinanceFilters } from "./_components/finance-filters";
import { StatusBadge } from "./_components/status-badge";
import { FinanceConfirmationProvider, useFinanceConfirmation } from "./_components/finance-confirmation";
import "./finance.css";
import {
  decimal,
  displayDate,
  exportCsv,
  jakartaToday,
  money,
  queryDefaults,
  tabs,
  units,
  type Account,
  type Journal,
  type OpenItem,
  type Payment,
  type Planning,
  type Register,
  type Reports,
  type Statement,
  type StatementDetail,
} from "./_lib/finance";

type Access = { canWrite: boolean; canAdmin: boolean };
type Data = {
  planning: Planning;
  accounts: Account[];
  journals: Journal[];
  total: number;
  reports: Reports;
  items: OpenItem[];
  payments: Payment[];
  periods: { _id: string; month: string; isLocked: boolean; reason: string }[];
  statements: Statement[];
  taxes: {
    _id: string;
    name: string;
    rate: string;
    effectiveFrom: string;
    effectiveTo: string;
  }[];
  events: {
    _id: string;
    action: string;
    recordId: string;
    createdAt: string;
  }[];
};
function Workspace() {
  const { t, locale } = useI18n();
  const confirm = useFinanceConfirmation();
  const router = useRouter();
  const params = useSearchParams();
  const query = useMemo(
    () => readPersistentQueryValues(params, queryDefaults),
    [params],
  );
  const tab = tabs.includes(query.tab) ? query.tab : "dashboard";
  const [access, setAccess] = useState<Access>({
    canWrite: false,
    canAdmin: false,
  });
  const [data, setData] = useState<Data | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0),
    [journal, setJournal] = useState<Journal | null>(null),
    [register, setRegister] = useState<Register | null>(null),
    [statement, setStatement] = useState<StatementDetail | null>(null);
  const [reason, setReason] = useState(""),
    [reversalDate, setReversalDate] = useState(jakartaToday),
    [matches, setMatches] = useState<Record<string, string>>({});
  const [bankCandidates, setBankCandidates] = useState<Register["rows"]>([]);
  const [savedJournalId, setSavedJournalId] = useState("");
  const [editingJournal, setEditingJournal] = useState(false);
  const dialogRef = useDialogFocus<HTMLElement>(Boolean(query.detail) && !loading);
  const codeError = useCallback(
    (e: unknown) => {
      const details =
        e instanceof ApiRequestError ? (e.details as { code?: string }) : null;
      return t(`finance.error.${details?.code || "server.failed"}`);
    },
    [t],
  );
  const href = (changes: Partial<typeof query>, resetPage = false) =>
    `/finance${buildListQueryString({ ...query, ...(resetPage ? { page: "1" } : {}), ...changes })}`;
  const change = (changes: Partial<typeof query>, resetPage = true) =>
    router.replace(href(changes, resetPage), { scroll: false });
  const currentList = `/finance${buildListQueryString({ ...query, detail: "", returnTo: "" })}`;
  const detailHref = (detail: string) =>
    href({ detail, returnTo: currentList });
  const closeHref = safePageReturn(query.returnTo, "/finance", currentList);
  useEffect(() => {
    const abort = new AbortController();
    let active = true;
    const get = <T,>(path: string) =>
      dataProvider.request<T>(`/api/finance${path}`, {
        cache: "no-store",
        signal: abort.signal,
      });
    async function load() {
      setLoading(true);
      setError("");
      setJournal(null);
      setEditingJournal(false);
      setStatement(null);
      setRegister(null);
      try {
        const permissions = await get<Access>("/access");
        if (!active) return;
        setAccess(permissions);
        const filter = new URLSearchParams({
          q: query.q,
          state: query.state,
          visibility: query.visibility,
          from: query.from,
          to: query.to,
          accountId: query.accountId,
          page: query.page,
          pageSize: query.pageSize,
        });
        const dates = new URLSearchParams({ from: query.from, to: query.to });
        const [
          accounts,
          journals,
          reports,
          items,
          payments,
          periods,
          statements,
          taxes,
          events,
          selected,
          reg,
          bank,
          planning,
        ] = await Promise.all([
          get<{ accounts: Account[] }>("/accounts"),
          get<{ journals: Journal[]; total: number }>(`/journals?${filter}`),
          get<Reports>(`/reports?${dates}`),
          get<{ items: OpenItem[] }>(`/open-items?${dates}`),
          get<{ payments: Payment[] }>(`/payments?${dates}`),
          get<{ periods: Data["periods"] }>("/periods"),
          get<{ statements: Statement[] }>("/statements"),
          get<{ taxes: Data["taxes"] }>("/taxes"),
          permissions.canAdmin && tab === "settings"
            ? get<{ events: Data["events"] }>("/audit")
            : Promise.resolve({ events: [] }),
          /^[a-f0-9]{24}$/.test(query.detail)
            ? get<{ journal: Journal }>(`/journals/${query.detail}`)
            : Promise.resolve(null),
          query.accountId
            ? get<Register>(`/register/${query.accountId}?${dates}&includeChildren=${query.includeChildren === "true"}`)
            : Promise.resolve(null),
          query.detail.startsWith("statement:")
            ? get<StatementDetail>(`/statements/${query.detail.slice(10)}`)
            : Promise.resolve(null),
          tab === "planning"
            ? get<Planning>(`/planning?${dates}`)
            : Promise.resolve({ budgets: [], previews: [], schedules: [] }),
        ]);
        if (!active) return;
        if (bank) {
          const candidates = await get<Register>(
            `/register/${bank.statement.accountId}?to=${bank.statement.to}`,
          );
          if (!active) return;
          setBankCandidates(candidates.rows);
        }
        setData({
          planning,
          accounts: accounts.accounts,
          journals: journals.journals,
          total: journals.total,
          reports,
          items: items.items,
          payments: payments.payments,
          periods: periods.periods,
          statements: statements.statements,
          taxes: taxes.taxes,
          events: events.events,
        });
        setJournal(selected?.journal || null);
        setRegister(reg);
        setStatement(bank);
      } catch (e) {
        if (active) {
          setError(codeError(e));
          setData(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
      abort.abort();
    };
  }, [query, revision, codeError, tab]);
  async function save(
    path: string,
    body: unknown,
    method = "POST",
    close = true,
  ) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setNotice("");
    setSavedJournalId("");
    try {
      const result = await dataProvider.request<{ journal?: Journal }>(
        `/api/finance${path}`,
        {
          method,
          body,
          invalidateCachePaths: "/api/finance",
        },
      );
      setNotice(t("finance.saved"));
      setSavedJournalId(result?.journal?._id || "");
      setRevision((r) => r + 1);
      if (close && query.detail) router.replace(closeHref, { scroll: false });
      return true;
    } catch (e) {
      setError(codeError(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const currency = (value: string) => (
    <span className="finance-money">
      <span className="text-slate-500">Rp</span>
      <span>{money(value, locale)}</span>
    </span>
  );
  const button = (mode: string, labelKey: string, primary = false) => (
    <Link
      className={primary ? "erp-button erp-button-primary" : "erp-button"}
      href={detailHref(`action:${mode}`)}
    >
      <Plus className="h-4 w-4" />
      {t(`finance.${labelKey}`)}
    </Link>
  );
  const journalLink = (id: string, label: string) => (
    <Link
      className="font-medium text-blue-600 hover:underline dark:text-blue-400"
      href={detailHref(id)}
    >
      {label}
    </Link>
  );
  const table = (
    headers: string[],
    rows: { id: string; cells: ReactNode[] }[],
  ) => (
    <div className="finance-table-scroll">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900">
          <tr>
            {headers.map((h) => (
              <th
                className="whitespace-nowrap text-left"
                data-numeric={["balance", "amount", "outstanding", "opening", "debit", "credit", "closing", "budget", "actual", "variance", "unapplied"].includes(h)}
                key={h}
              >
                {t(`finance.${h}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.id}
              className="border-b border-slate-100 hover:bg-blue-50/40 dark:border-slate-800 dark:hover:bg-slate-900"
            >
              {r.cells.map((cell, i) => (
                <td key={i} className="p-3 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td
                colSpan={headers.length}
                className="p-10 text-center text-slate-500"
              >
                <div className="finance-empty"><FileText size={28} /><strong>{t("finance.emptyStateTitle")}</strong><p>{t("finance.checkFiltersHint")}</p></div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
  const accountName = (id: string) => {
    const a = data?.accounts.find((a) => a._id === id);
    return a ? `${a.code} · ${a.name}` : id;
  };
  const isBusiness = ["receivable", "payable"].includes(tab);
  const kind = tab === "payable" ? "payable" : "receivable";
  const search = (text: string) =>
    text.toLocaleLowerCase().includes(query.q.toLocaleLowerCase());
  const page = Math.max(1, Number(query.page) || 1),
    pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 25));
  const paginated = <T,>(rows: T[]) =>
    rows.slice((page - 1) * pageSize, page * pageSize);
  const filteredItems =
    data?.items.filter(
      (i) => i.kind === kind && search(`${i.reference} ${i.partyName}`) &&
        (!query.aging || (units(i.outstanding) > BigInt(0) &&
          (query.aging === "overdue" ? i.daysOverdue > 0 : i.daysOverdue <= 0))),
    ) || [];
  const reportRows =
    data?.reports.rows.filter(
      (r) =>
        (!query.accountId || r.accountId === query.accountId) &&
        search(`${r.code} ${r.name}`),
    ) || [];
  const regRows =
    register?.rows.filter((r) => search(`${r.reference} ${r.description}`)) ||
    [];
  const accountRows = useMemo(() => {
    const all = data?.accounts || [],
      result: { account: Account; depth: number }[] = [],
      seen = new Set<string>();
    function visit(parentId: string | undefined, depth: number) {
      for (const account of all.filter(
        (a) => (a.parentId || undefined) === parentId,
      )) {
        if (seen.has(account._id)) continue;
        seen.add(account._id);
        result.push({ account, depth });
        visit(account._id, depth + 1);
      }
    }
    visit(undefined, 0);
    return result;
  }, [data?.accounts]);
  const collapsed = useMemo(() => new Set(query.collapsedAccounts.split(",").filter(Boolean)), [query.collapsedAccounts]);
  const [showHiddenAccounts,setShowHiddenAccounts]=useState(false);
  const visibleAccounts = accountRows.filter(({ account }) => {
    if(account.isHidden && !showHiddenAccounts) return false;
    let parent = account.parentId;
    const seen = new Set<string>();
    while (parent && !seen.has(parent)) {
      if (collapsed.has(parent) || (!showHiddenAccounts && data?.accounts.find(a=>a._id===parent)?.isHidden)) return false;
      seen.add(parent);
      parent = data?.accounts.find((a) => a._id === parent)?.parentId;
    }
    return search(`${account.code} ${account.name}`);
  });
  const tabHref = (next: string, options: Partial<typeof query> = {}) => href({ tab: next, q: "", state: "", aging: "", visibility: "active", accountId: "", includeChildren: "false", page: "1", detail: "", returnTo: "", ...options });
  const actionHref = (mode: string, next = tab) => href({ tab: next, detail: "action:" + mode, returnTo: currentList });
  const primaryAction = tab === "accounts" ? (access.canAdmin ? ["account", "newAccount"] : null)
    : ["dashboard", "journals"].includes(tab) ? (access.canWrite ? ["journal", "newJournal"] : null)
    : ["receivable", "payable"].includes(tab) ? (access.canWrite ? ["payment", tab === "receivable" ? "recordReceipt" : "newPayment"] : null)
    : tab === "bank" ? (access.canWrite ? ["statement", "importStatement"] : null)
    : tab === "planning" ? (access.canAdmin ? ["budget", "newBudget"] : null)
    : tab === "settings" ? (access.canAdmin ? ["period", "managePeriod"] : null) : null;
  const exportReport = () => exportCsv([
    ["code", "name", "opening", "debit", "credit", "closing"],
    ...reportRows.map((r) => [r.code, r.name, r.opening, r.debit, r.credit, r.closing]),
  ], "PPP-ledger.csv");
  let total =
    tab === "accounts"
      ? visibleAccounts.length
      : tab === "reports"
        ? reportRows.length
        : isBusiness
          ? filteredItems.length
          : tab === "journals"
            ? query.accountId
              ? regRows.length
              : data?.total || 0
            : 0;
  if (tab === "bank") total = data?.statements.length || 0;
  return (
    <main className="finance-workspace erp-page space-y-5">
      <header className="finance-header">
        <div>
          <div className="finance-breadcrumb"><Link href={tabHref("dashboard")}>{t("finance.title")}</Link><ChevronRight size={14} /><span>{t("finance.tab." + tab)}</span><span className="finance-context">{t("finance.bookContext")}</span></div>
          <h1>{tab === "journals" && query.accountId ? accountName(query.accountId) : t("finance.tab." + tab)}</h1>
          <p className="finance-header-description">{t("finance.pageDescription." + (tab === "journals" && query.accountId ? "register" : tab))}</p>
        </div>
        <div className="finance-header-actions">
          <button className="erp-icon-button" title={t("finance.refresh")} aria-label={t("finance.refresh")} onClick={() => setRevision((r) => r + 1)} disabled={loading || busy}>{loading ? <LoadingSpinner /> : <RefreshCw size={17} />}</button>
          {primaryAction && button(primaryAction[0], primaryAction[1], true)}
          {tab === "reports" && data && <button className="erp-button erp-button-primary" onClick={exportReport}><Download size={17} />{t("finance.exportCsv")}</button>}
        </div>
      </header>
      <FinanceNavigation tab={tab} href={tabHref} onNavigate={(url) => router.push(url, { scroll: false })} />
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {notice}
          {savedJournalId && (
            <span className="ml-3">
              {journalLink(savedJournalId, t("finance.journalDetail"))}
            </span>
          )}
        </p>
      )}
      <FinanceFilters query={query} tab={tab} accounts={data?.accounts || []} onChange={change} />
      {loading && !data && <ApiLoadingState />}
      {data && (
        <div className={loading ? "finance-content is-updating space-y-6" : "finance-content space-y-6"} aria-busy={loading}>
          {tab === "dashboard" && <FinanceOverview reports={data.reports} items={data.items} journals={data.journals}
            canWrite={access.canWrite} tabHref={tabHref} journalHref={detailHref} actionHref={actionHref} />}
          {tab === "accounts" && (
            <section className="erp-panel">
              <header className="finance-panel-heading">
                <div><h2>{t("finance.chartOfAccounts")}</h2><p>{t("finance.accountBalanceShort")}</p></div>
                {access.canAdmin && data.accounts.length === 0 && <button className="erp-button" disabled={busy} onClick={async () => {
                  if (await confirm(t("finance.confirmSeed"))) void save("/accounts/seed", {}, "POST", false);
                }}>{t("finance.seed")}</button>}
              </header>
              <label className="flex items-center gap-2 mb-3 text-sm"><input type="checkbox" checked={showHiddenAccounts} onChange={event=>setShowHiddenAccounts(event.target.checked)} />{t("finance.showHiddenAccounts")}</label>
              {table(["code", "name", "accountType", "balance", "state", "actions"],
                paginated(visibleAccounts).map(({ account: a, depth }) => ({
                  id: a._id,
                  cells: [
                    <span key="code" className="finance-account-code">{a.code}</span>,
                    <div key="name" style={{ paddingLeft: depth * 18 }} className="flex items-start gap-2">
                      {a.isPlaceholder && <button className="mt-0.5 text-slate-500" aria-label={t("finance.expand")} aria-expanded={!collapsed.has(a._id)} onClick={async () => {
                        const next = new Set(collapsed);
                        if (next.has(a._id)) next.delete(a._id); else next.add(a._id);
                        change({ collapsedAccounts: [...next].join(",") });
                      }}>{collapsed.has(a._id) ? <Plus size={16} /> : <span className="block w-4 text-center">−</span>}</button>}
                      <div><Link className="finance-account-name hover:underline" href={href({ tab: "journals", accountId: a._id, includeChildren: String(a.isPlaceholder), page: "1" })}>{a.name}</Link>
                        {a.description && <p className="finance-account-description">{a.description}</p>}
                      </div>
                    </div>,
                    <span key="type" className="text-sm text-slate-500">{t("finance.type." + a.accountType)}</span>,
                    currency(data.reports.rows.find((r) => r.accountId === a._id)?.totalBalance || "0"),
                    <StatusBadge key="state" state={a.isActive ? "active" : "inactive"} />,
                    access.canAdmin && <div key="actions" className="finance-row-actions">
                      <Link className="erp-icon-button" title={t("finance.editAccount")} aria-label={t("finance.editAccount") + " · " + a.name} href={detailHref("account:" + a._id)}><Pencil size={16} /></Link>
                      <button className="erp-icon-button" disabled={busy || loading} title={t(a.isActive ? "finance.deactivate" : "finance.activate")} aria-label={t(a.isActive ? "finance.deactivate" : "finance.activate") + " · " + a.name} onClick={async () => {
                        if (await confirm(t("finance.confirmAccount") + " " + a.code + " · " + a.name)) void save("/accounts/" + a._id, { isActive: !a.isActive }, "PATCH", false);
                      }}><Power size={16} /></button>
                      <button className="erp-icon-button finance-danger-action" disabled={busy || loading} title={t("finance.deleteAccount")} aria-label={t("finance.deleteAccount") + " · " + a.name} onClick={async () => {
                        if (await confirm(t("finance.confirmDeleteAccount", { account: a.code + " · " + a.name }), { title: t("finance.deleteAccount"), confirmLabel: t("finance.deleteAccount"), variant: "danger" }))
                          void save("/accounts/" + a._id, {}, "DELETE", false);
                      }}><Trash2 size={16} /></button>
                    </div>,
                  ],
                })))}
            </section>
          )}
          {tab === "journals" && (
            <section className="erp-panel">
              <header className="finance-panel-heading"><div><h2>{t(query.accountId ? "finance.accountMovements" : "finance.journalList")}</h2><p>{t(query.accountId ? "finance.registerShortHint" : "finance.journalListHint")}</p></div></header>
              {!query.accountId && <div className="finance-view-tabs">
                <button aria-pressed={query.visibility !== "deleted"} onClick={() => change({ visibility: "active" })}><BookOpen size={16} />{t("finance.activeJournals")}</button>
                <button aria-pressed={query.visibility === "deleted"} onClick={() => change({ visibility: "deleted", state: "" })}><Archive size={16} />{t("finance.deletedJournals")}</button>
              </div>}
              {register && <div className="finance-account-summary">
                <span><span>{t("finance.opening")}</span>{currency(decimal(units(register.opening) * (["liability","payable","equity","income"].includes(data.accounts.find(a=>a._id===query.accountId)?.accountType || "") ? BigInt(-1) : BigInt(1))))}</span>
                <span><span>{t("finance.closing")}</span><strong>{currency(decimal(units(register.closing) * (["liability","payable","equity","income"].includes(data.accounts.find(a=>a._id===query.accountId)?.accountType || "") ? BigInt(-1) : BigInt(1))))}</strong></span>
                <label className="ml-auto flex items-center gap-2"><input type="checkbox" checked={query.includeChildren === "true"} onChange={(e) => change({ includeChildren: String(e.target.checked) })} />{t("finance.includeChildren")}</label>
              </div>}
              <LedgerTable
                key={query.accountId || "general"}
                accounts={data.accounts}
                accountId={query.accountId}
                rows={paginated(regRows)}
                journals={data.journals}
                canWrite={
                  access.canWrite &&
                  (Boolean(query.accountId) || query.visibility !== "deleted")
                }
                canAdmin={access.canAdmin}
                busy={busy || loading}
                error={error}
                accountHref={(id) =>
                  href({
                    tab: "journals",
                    accountId: id,
                    includeChildren: "false",
                    page: "1",
                    detail: "",
                    returnTo: "",
                  })
                }
                journalHref={detailHref}
                onSave={save}
              />
            </section>
          )}
          {isBusiness && (
            <>
              <section className="grid gap-4 sm:grid-cols-3">
                {[
                  ["outstanding", decimal(filteredItems.reduce((sum, item) => sum + units(item.outstanding), BigInt(0)))],
                  ["overdueBalance", decimal(filteredItems.filter((item) => item.daysOverdue > 0).reduce((sum, item) => sum + units(item.outstanding), BigInt(0)))],
                  ["unapplied", decimal(data.payments.filter((payment) => payment.kind === kind).reduce((sum, payment) => sum + units(payment.unapplied), BigInt(0)))],
                ].map(([key, value]) => <article className="erp-panel p-5" key={key}><p className="mb-3 text-sm text-slate-500">{t("finance." + key)}</p><div className="text-lg font-semibold">{currency(value)}</div></article>)}
              </section>
              <section className="erp-panel">
                <div className="finance-panel-heading">
                  <h2 className="font-semibold">{t(`finance.tab.${kind}`)}</h2>
                  <div className="flex flex-wrap gap-2">
                    {access.canAdmin && (
                      <>
                        {button("source", "postSource")}
                        {button("credit", "creditNote")}
                      </>
                    )}
                    {access.canWrite && (
                      <>
                        
                        {button("allocation", "allocate")}
                      </>
                    )}
                  </div>
                </div>
                {table(
                  [
                    "reference",
                    "partyName",
                    "dueDate",
                    "amount",
                    "outstanding",
                    "daysOverdue",
                    "agingBucket",
                  ],
                  paginated(filteredItems).map((i) => ({
                    id: i._id,
                    cells: [
                      journalLink(i.journalId, i.reference),
                      <Link key={i._id + ":party"} className="text-blue-600" href={detailHref(`party:${i.kind}:${i.partyId}`)}>{i.partyName}</Link>,
                      displayDate(i.dueDate, locale),
                      currency(i.amount),
                      currency(i.outstanding),
                      i.daysOverdue,
                      t(`finance.aging.${i.agingBucket}`),
                    ],
                  })),
                )}
              </section>
              <section className="erp-panel">
                <h2 className="p-4 font-semibold">{t("finance.payments")}</h2>
                {table(
                  [
                    "postingDate",
                    "reference",
                    "partyName",
                    "amount",
                    "unapplied",
                  ],
                  data.payments
                    .filter(
                      (p) =>
                        p.kind === kind &&
                        search(`${p.reference} ${p.partyName}`),
                    )
                    .map((p) => ({
                      id: p._id,
                      cells: [
                        displayDate(p.postingDate, locale),
                        <Link key={p._id} href={detailHref("payment:" + p._id)} className="text-blue-600">{p.reference}{p.isCanceled && <span className="ml-2 text-red-600">{t("finance.paymentCanceled")}</span>}</Link>,
                        <Link key={p._id + ":party"} className="text-blue-600" href={detailHref(`party:${p.kind}:${p.partyId}`)}>{p.partyName}</Link>,
                        currency(p.amount),
                        currency(p.unapplied),
                      ],
                    })),
                )}
              </section>
            </>
          )}
          {tab === "bank" && <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.accounts.filter((a) => !a.isPlaceholder && ["bank", "cash"].includes(a.accountType)).map((account) => <Link
                className="erp-panel finance-metric" key={account._id} href={href({ tab: "journals", accountId: account._id, includeChildren: "false", page: "1" })}>
                <div className="finance-metric-top"><span>{account.name}</span><Landmark size={18} /></div>
                <div className="finance-metric-value">{currency(data.reports.rows.find((row) => row.accountId === account._id)?.normalBalance || "0")}</div>
                <p>{account.code} · {t("finance.ledgerBalance")}</p>
              </Link>)}
            </section>
            <section className="erp-panel">
              <header className="finance-panel-heading"><div><h2>{t("finance.bankStatements")}</h2><p>{t("finance.bankStatementsHint")}</p></div>{access.canWrite && button("transfer", "transfer")}</header>
              {table(["reference", "accountId", "from", "to", "state"], paginated(data.statements).map((s) => ({
                id: s._id, cells: [
                  <Link key={s._id} className="text-blue-600" href={detailHref("statement:" + s._id)}>{s.reference}</Link>,
                  accountName(s.accountId), displayDate(s.from, locale), displayDate(s.to, locale), <StatusBadge key="state" state={s.state} />,
                ],
              })))}
            </section>
          </>}
          {tab === "reports" && (
            <>
              <section className="grid gap-4 lg:grid-cols-2">
                {(
                  [
                    "trialBalance",
                    "profitLoss",
                    "balanceSheet",
                    "cashFlow",
                  ] as const
                ).map((report) => (
                  <article className="erp-panel space-y-3 p-4" key={report}>
                    <h2 className="font-semibold">{t(`finance.${report}`)}</h2>
                    {Object.entries(data.reports[report]).map(
                      ([key, value]) => (
                        <div
                          key={key}
                          className="flex justify-between gap-4 text-sm"
                        >
                          <span>{t(`finance.${key}`)}</span>
                          {currency(value)}
                        </div>
                      ),
                    )}
                  </article>
                ))}
              </section>
              <section className="erp-panel">
                <div className="flex items-center justify-between p-4">
                  <h2 className="font-semibold">
                    {t("finance.accountMovements")}
                  </h2>

                </div>
                {table(
                  ["code", "name", "opening", "debit", "credit", "closing"],
                  paginated(reportRows).map((r) => ({
                    id: r.accountId,
                    cells: [
                      r.code,
                      <Link
                        key={r.accountId}
                        className="text-blue-600"
                        href={href({
                          tab: "journals",
                          accountId: r.accountId,
                          page: "1",
                        })}
                      >
                        {r.name}
                      </Link>,
                      currency(r.opening),
                      currency(r.debit),
                      currency(r.credit),
                      currency(r.closing),
                    ],
                  })),
                )}
              </section>
            </>
          )}
          {tab === "planning" && (
            <>
              <section className="erp-panel">
                <div className="finance-panel-heading">
                  <h2 className="font-semibold">{t("finance.tab.planning")}</h2>
                  {access.canAdmin && (
                    <div className="flex gap-2">
                      
                      {button("schedule", "newSchedule")}
                    </div>
                  )}
                </div>
                {table(
                  ["month", "accountId", "budget", "actual", "variance"],
                  data.planning.budgets.map((b) => ({
                    id: b._id,
                    cells: [
                      b.month,
                      b.accountName,
                      currency(b.budget),
                      currency(b.actual),
                      currency(b.variance),
                    ],
                  })),
                )}
              </section>
              <section className="erp-panel">
                <p className="p-4 text-sm text-slate-500">
                  {t("finance.scheduleHint")}
                </p>
                {table(["name", "frequency", "startDate", "endDate", "state", "actions"], data.planning.schedules.map((schedule) => ({ id: schedule._id, cells: [schedule.name, `${schedule.interval || 1} · ${t("finance.frequency." + (schedule.frequency || "monthly"))}`, schedule.startDate, schedule.endDate, t(schedule.isActive ? "finance.active" : "finance.inactive"), access.canAdmin && <Link key={schedule._id} className="text-blue-600" href={detailHref("schedule:" + schedule._id)}>{t("finance.editSchedule")}</Link>] })))}
                {table(
                  ["postingDate", "name", "actions"],
                  data.planning.previews.map((p) => ({
                    id: `${p.scheduleId}:${p.postingDate}`,
                    cells: [
                      displayDate(p.postingDate, locale),
                      p.name,
                      p.generated
                        ? t("finance.generated")
                        : access.canWrite && (
                            <button
                              className="erp-button"
                              disabled={busy}
                              onClick={() =>
                                void save(
                                  `/schedules/${p.scheduleId}/generate`,
                                  { postingDate: p.postingDate },
                                  "POST",
                                  false,
                                )
                              }
                            >
                              {t("finance.generateDraft")}
                            </button>
                          ),
                    ],
                  })),
                )}
              </section>
            </>
          )}
          {tab === "settings" && (
            <>
              <section className="erp-panel space-y-4 p-4">
                <h2 className="font-semibold">{t("finance.tab.settings")}</h2>
                <p className="text-sm text-slate-500">
                  {t("finance.settingsHint")}
                </p>
                {access.canAdmin && (
                  <div className="flex flex-wrap gap-2">
                    
                    {button("tax", "newTax")}
                    {button("access", "grantAccess")}
                  </div>
                )}
                {table(
                  ["month", "state", "reason"],
                  data.periods.map((p) => ({
                    id: p._id,
                    cells: [
                      p.month,
                      t(p.isLocked ? "finance.lock" : "finance.unlock"),
                      p.reason,
                    ],
                  })),
                )}
              </section>
              <section className="erp-panel">
                {table(
                  ["name", "rate", "effectiveFrom", "effectiveTo"],
                  data.taxes.map((tax) => ({
                    id: tax._id,
                    cells: [
                      tax.name,
                      tax.rate,
                      displayDate(tax.effectiveFrom, locale),
                      displayDate(tax.effectiveTo, locale),
                    ],
                  })),
                )}
              </section>
              {access.canAdmin && (
                <section className="erp-panel">
                  <h2 className="p-4 font-semibold">{t("finance.audit")}</h2>
                  {table(
                    ["postingDate", "actions", "reference"],
                    data.events.map((e) => ({
                      id: e._id,
                      cells: [
                        e.createdAt,
                        t(`finance.audit.${e.action}`),
                        e.recordId,
                      ],
                    })),
                  )}
                </section>
              )}
            </>
          )}
          {!["dashboard", "settings", "planning"].includes(tab) && (
            <footer className="finance-pagination flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>{t("finance.rowCount", { count: total })}</span>
              <div className="flex items-center gap-3">
                <label>
                  {t("finance.pageSize")}{" "}
                  <select
                    className="erp-field"
                    value={query.pageSize}
                    onChange={(e) => change({ pageSize: e.target.value })}
                  >
                    {[10, 25, 50, 100].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="erp-button"
                  disabled={page <= 1}
                  onClick={() => change({ page: String(page - 1) }, false)}
                >
                  {t("finance.previous")}
                </button>
                <span>
                  {page} / {Math.max(1, Math.ceil(total / pageSize))}
                </span>
                <button
                  className="erp-button"
                  disabled={page * pageSize >= total}
                  onClick={() => change({ page: String(page + 1) }, false)}
                >
                  {t("finance.next")}
                </button>
              </div>
            </footer>
          )}
        </div>
      )}
      {query.detail && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 p-4 sm:p-8">
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="finance-dialog-title"
            className={"finance-dialog erp-panel mx-auto space-y-5 p-5 shadow-xl " + (query.detail.startsWith("account:") || ["action:account", "action:period", "action:access", "action:budget"].includes(query.detail) ? "max-w-2xl" : "max-w-5xl")}
          >
            <header className="finance-dialog-header flex items-center justify-between gap-3">
              <h2 id="finance-dialog-title" className="text-xl font-semibold">
                {t(
                  /^[a-f0-9]{24}$/.test(query.detail)
                    ? "finance.journalDetail"
                    : query.detail.startsWith("account:")
                      ? "finance.editAccount"
                    : query.detail.startsWith("statement:")
                      ? "finance.statementDetail"
                    : query.detail.startsWith("payment:")
                      ? "finance.editPayment"
                    : query.detail.startsWith("schedule:")
                      ? "finance.editSchedule"
                    : query.detail.startsWith("party:")
                      ? "finance.partyStatement"
                      : `finance.action.${query.detail.slice(7)}`,
                )}
              </h2>
              <Link
                className="erp-button"
                href={closeHref}
                aria-label={t("finance.close")}
              >
                <X className="h-5 w-5" />
              </Link>
            </header>
            {error && (
              <p role="alert" className="text-red-600">
                {error}
              </p>
            )}
            {loading ? (
              <ApiLoadingState />
            ) : (
              <>
                {query.detail.startsWith("account:") && data && (
                  access.canAdmin && data.accounts.some((a) => a._id === query.detail.slice(8)) ?
                    <ActionForm key={query.detail} mode="editAccount" kind={kind}
                      accounts={data.accounts} items={data.items} payments={data.payments}
                      busy={busy || loading} initialAccount={data.accounts.find((a) => a._id === query.detail.slice(8))} onSave={save} onCancel={() => router.replace(closeHref, { scroll: false })} />
                    : <p>{t("finance.error.access.denied")}</p>
                )}
                {query.detail.startsWith("action:") &&
                  data &&
                  (access.canWrite ? (
                    <ActionForm
                      key={query.detail}
                      mode={query.detail.slice(7)}
                      kind={kind}
                      accounts={data.accounts}
                      items={data.items}
                      payments={data.payments}
                      busy={busy || loading}
                      onSave={save}
                      onCancel={() => router.replace(closeHref, { scroll: false })}
                    />
                  ) : (
                    <p>{t("finance.error.access.denied")}</p>
                  ))}
                {journal && (
                  <>
                    <div className="flex flex-wrap justify-between gap-4">
                      <div>
                        <p className="font-semibold">{journal.reference}</p>
                        <p className="mt-1 text-sm">{journal.description}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {t("finance.cashFlowCategory")}:{" "}
                          {t(
                            `finance.${journal.cashFlowCategory || "unclassified"}`,
                          )}
                        </p>
                        {journal.taxInvoiceReference && (
                          <p className="mt-1 text-sm">
                            {t("finance.taxInvoiceReference")}:{" "}
                            {journal.taxInvoiceReference}
                          </p>
                        )}
                      </div>
                      <div className="text-sm">
                        <span className="mr-3">{displayDate(journal.postingDate, locale)}</span>
                        <StatusBadge state={journal.deletedAt ? "deleted" : journal.isVoided ? "voided" : journal.state} />
                      </div>
                    </div>
                    {access.canWrite &&
                      !editingJournal &&
                      ["draft", "posted"].includes(journal.state) &&
                      journal.sourceType === "manual" && !journal.isVoided &&
                      !journal.deletedAt && (
                        <button
                          type="button"
                          className="erp-button"
                          disabled={busy}
                          onClick={() => setEditingJournal((value) => !value)}
                        >
                          {t(
                            editingJournal
                              ? "finance.cancelEdit"
                              : "finance.editJournal",
                          )}
                        </button>
                      )}
                    {editingJournal &&
                      access.canWrite &&
                      data &&
                      ["draft", "posted"].includes(journal.state) &&
                      !journal.deletedAt && (
                        <ActionForm
                          key={`${journal._id}:${journal.revision || 0}`}
                          mode="journal"
                          kind={kind}
                          accounts={data.accounts}
                          items={data.items}
                          payments={data.payments}
                          busy={busy || loading}
                          initialJournal={journal}
                          onCancel={() => setEditingJournal(false)}
                          onSave={save}
                        />
                      )}
                    {table(
                      ["accountId", "memo", "debit", "credit"],
                      journal.lines.map((l, i) => ({
                        id: String(i),
                        cells: [
                          accountName(l.accountId),
                          l.memo,
                          currency(l.debit),
                          currency(l.credit),
                        ],
                      })),
                    )}
                    {journal.sourceId &&
                      ["invoice", "bill"].includes(journal.sourceType) && (
                        <Link
                          className="text-blue-600"
                          href={`/${journal.sourceType === "invoice" ? "invoice" : "pembelian"}/form?id=${journal.sourceId}&returnTo=${encodeURIComponent(`/finance${buildListQueryString(query)}`)}`}
                        >
                          {t("finance.openSource")}
                        </Link>
                      )}
                    {journal.reversalOf &&
                      journalLink(
                        journal.reversalOf,
                        t("finance.originalJournal"),
                      )}
                    {journal.reversedBy &&
                      journalLink(
                        journal.reversedBy,
                        t("finance.reversalJournal"),
                      )}
                    <JournalActions
                      journal={journal}
                      canAdmin={access.canWrite && !editingJournal}
                      busy={busy || loading}
                      error={error}
                      close
                      onSave={save}
                    />
                    {!editingJournal && data && <TransactionTools journal={journal} accounts={data.accounts} canWrite={access.canWrite} canAdmin={access.canAdmin} busy={busy || loading} onSave={save} />}
                    {journal.sourceType === "payment" && journal.sourceId && <Link className="text-blue-600" href={detailHref("payment:" + journal.sourceId)}>{t("finance.editPayment")}</Link>}
                    {access.canAdmin && data && ["invoice", "bill"].includes(journal.sourceType) && journal.state === "draft" && <>
                      <p className="text-sm">{t("finance.repostSourceHint")}</p>
                      <ActionForm mode="source" kind={journal.sourceType === "invoice" ? "receivable" : "payable"} accounts={data.accounts} items={data.items} payments={data.payments} busy={busy || loading} initialJournal={journal} onSave={save} />
                    </>}
                    {journal.deletedAt && (
                      <p className="text-sm text-red-600">
                        {t("finance.state.deleted")} · {journal.deletionReason}
                      </p>
                    )}
                    {access.canAdmin &&
                      journal.state === "draft" &&
                      !["invoice", "bill"].includes(journal.sourceType) &&
                      !journal.deletedAt &&
                      !editingJournal && (
                        <button
                          className="erp-button-primary"
                          disabled={busy}
                          onClick={async () => {
                            if (await confirm(t("finance.confirmPost")))
                              void save(`/journals/${journal._id}/post`, {});
                          }}
                        >
                          {t("finance.post")}
                        </button>
                      )}
                    {access.canAdmin &&
                      journal.state === "posted" &&
                      !journal.isVoided && ["manual", "transfer"].includes(journal.sourceType) && (
                        <div className="grid gap-3 sm:grid-cols-3">
                          <label className="grid gap-1 text-sm">
                            {t("finance.postingDate")}
                            <AppDateInput
                              className="erp-field"
                              value={reversalDate}
                              onValueChange={setReversalDate}
                              required
                            />
                          </label>
                          <label className="grid gap-1 text-sm">
                            {t("finance.reason")}
                            <input
                              className="erp-field"
                              value={reason}
                              onChange={(e) => setReason(e.target.value)}
                            />
                          </label>
                          <button
                            className="erp-button self-end"
                            disabled={busy || !reason.trim()}
                            onClick={async () => {
                              if (await confirm(t("finance.confirmReverse")))
                                void save(`/journals/${journal._id}/reverse`, {
                                  postingDate: reversalDate,
                                  reason,
                                });
                            }}
                          >
                            {t("finance.reverse")}
                          </button>
                        </div>
                      )}
                  </>
                )}
                {query.detail.startsWith("payment:") && <PaymentDetail key={`${query.detail}:${revision}`} id={query.detail.slice(8)} canWrite={access.canWrite} canAdmin={access.canAdmin} busy={busy || loading} onSave={save} journalHref={detailHref} />}
                {query.detail.startsWith("party:") && <PartyStatement kind={query.detail.split(":")[1]} partyId={query.detail.split(":")[2]} from={query.from} to={query.to} journalHref={detailHref} />}
                {query.detail.startsWith("schedule:") && data && access.canAdmin && data.planning.schedules.filter((row) => row._id === query.detail.slice(9)).map((schedule) => <ScheduleEditor key={schedule._id} schedule={schedule} busy={busy || loading} onSave={save} />)}
                {statement && data && <BankReconciliation key={`${statement.statement._id}:${revision}`} data={statement} candidates={bankCandidates} accounts={data.accounts} busy={busy || loading} canWrite={access.canWrite} canAdmin={access.canAdmin} journalHref={detailHref} onSave={save} />}
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
export default function FinancePage() {
  return (
    <Suspense fallback={<ApiLoadingState />}>
      <FinanceConfirmationProvider><Workspace /></FinanceConfirmationProvider>
    </Suspense>
  );
}
