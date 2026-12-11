"use client";
import Link from "next/link";
import { Banknote, CircleCheck, CircleAlert, FileText, Landmark, Plus, ReceiptText, WalletCards } from "lucide-react";
import { useI18n } from "../../_i18n/provider";
import { decimal, displayDate, money, units, type Journal, type OpenItem, type Reports } from "../_lib/finance";
import { StatusBadge } from "./status-badge";
type Props = {
  reports: Reports; items: OpenItem[]; journals: Journal[]; canWrite: boolean;
  tabHref: (tab: string, options?: { aging?: string }) => string; journalHref: (id: string) => string;
  actionHref: (mode: string, tab?: string) => string;
};
export function FinanceOverview({ reports, items, journals, canWrite, tabHref, journalHref, actionHref }: Props) {
  const { t, locale } = useI18n();
  const amount = (value: string) => <span className="finance-money"><span>Rp</span><span>{money(value, locale)}</span></span>;
  const outstanding = (kind: string, overdue = false) => decimal(items.filter((i) => i.kind === kind && (!overdue || i.daysOverdue > 0))
    .reduce((sum, i) => sum + units(i.outstanding), BigInt(0)));
  const cards = [
    { key: "cashPosition", value: reports.cashFlow.closing, hint: "cashPositionHint", tab: "bank", icon: Landmark, color: "blue" },
    { key: "receivableBalance", value: outstanding("receivable"), hint: "receivableHint", tab: "receivable", icon: ReceiptText, color: "violet" },
    { key: "payableBalance", value: outstanding("payable"), hint: "payableHint", tab: "payable", icon: WalletCards, color: "amber" },
    { key: "netProfit", value: reports.profitLoss.profit, hint: "profitHint", tab: "reports", icon: Banknote, color: "green" },
  ];
  const flows = ["operating", "investing", "financing", "unclassified"].map((key) => ({ key, value: units(reports.cashFlow[key]) }));
  const max = flows.reduce((largest, { value }) => { const abs = value < BigInt(0) ? -value : value; return abs > largest ? abs : largest; }, BigInt(0));
  const balanced = units(reports.trialBalance.difference) === BigInt(0) && units(reports.balanceSheet.difference) === BigInt(0);
  const CheckIcon = balanced ? CircleCheck : CircleAlert;
  return <>
    <section className="finance-metrics" aria-label={t("finance.financialSnapshot")}>
      {cards.map(({ key, value, hint, tab, icon: Icon, color }) => <Link className="finance-metric erp-panel" href={tabHref(tab)} key={key}>
        <div className="finance-metric-top"><span>{t("finance." + key)}</span><span className={"finance-metric-icon finance-metric-icon--" + color}><Icon size={19} /></span></div>
        <div className="finance-metric-value">{amount(value)}</div>
        <p>{t("finance." + hint)}</p>
      </Link>)}
    </section>
    <div className="finance-overview-grid">
      <section className="erp-panel finance-activity">
        <header className="finance-panel-heading"><div><h2>{t("finance.recentJournals")}</h2><p>{t("finance.recentJournalsHint")}</p></div><Link className="finance-text-button" href={tabHref("journals")}>{t("finance.viewAll")}</Link></header>
        {journals.length > 0 ? <div className="finance-table-scroll"><table>
          <thead><tr>{["transaction", "amount", "state"].map((key) => <th key={key}>{t("finance." + key)}</th>)}</tr></thead>
          <tbody>{journals.slice(0, 5).map((journal) => <tr key={journal._id}>
            <td><Link className="finance-transaction-link" href={journalHref(journal._id)}>{journal.description}<span>{journal.reference} · {displayDate(journal.postingDate, locale)}</span></Link></td>
            <td>{amount(decimal(journal.lines.reduce((sum, line) => sum + units(line.debit), BigInt(0))))}</td>
            <td><StatusBadge state={journal.state} /></td>
          </tr>)}</tbody>
        </table></div> : <div className="finance-empty"><FileText size={28} /><strong>{t("finance.noTransactions")}</strong><p>{t("finance.noTransactionsHint")}</p>
          {canWrite && <Link className="erp-button erp-button-primary" href={actionHref("journal")}><Plus size={16} />{t("finance.newJournal")}</Link>}
        </div>}
      </section>
      <section className="erp-panel finance-workload">
        <header className="finance-panel-heading"><div><h2>{t("finance.needsAttention")}</h2><p>{t("finance.needsAttentionHint")}</p></div></header>
        {["receivable", "payable"].map((kind) => {
          const overdue = items.filter((i) => i.kind === kind && i.daysOverdue > 0 && units(i.outstanding) > BigInt(0));
          return <Link className="finance-attention-row" key={kind} href={tabHref(kind, { aging: "overdue" })}>
            <div><span>{t("finance.overdue." + kind)}</span><strong>{amount(outstanding(kind, true))}</strong></div>
            <span className={overdue.length ? "finance-count-warning" : "finance-count-neutral"}>{t("finance.documentCount", { count: overdue.length })}</span>
          </Link>;
        })}
        <div className="finance-quick-actions"><h3>{t("finance.quickActions")}</h3>
          {canWrite ? <>
            <Link href={actionHref("payment", "receivable")}><ReceiptText size={17} />{t("finance.recordReceipt")}</Link>
            <Link href={actionHref("payment", "payable")}><WalletCards size={17} />{t("finance.newPayment")}</Link>
            <Link href={actionHref("statement", "bank")}><Landmark size={17} />{t("finance.importStatement")}</Link>
          </> : <p>{t("finance.viewOnlyHint")}</p>}
        </div>
      </section>
      <section className="erp-panel finance-cashflow-panel">
        <header className="finance-panel-heading"><div><h2>{t("finance.cashFlow")}</h2><p>{t("finance.cashFlowChartHint")}</p></div><Link className="finance-text-button" href={tabHref("reports")}>{t("finance.viewReport")}</Link></header>
        <div className="finance-cashflow-body">
          <div className="finance-cashflow-totals">
            {["opening", "netChange", "closing"].map((key) => <div key={key}><span>{t("finance." + key)}</span><strong>{amount(reports.cashFlow[key])}</strong></div>)}
          </div>
          {max > BigInt(0) ? <div className="finance-flow-bars">{flows.map(({ key, value }) => <div className="finance-flow-row" key={key}>
            <span>{t("finance." + key)}</span>
            <div className="finance-flow-track" aria-hidden="true"><span className={value < BigInt(0) ? "is-negative" : ""} style={{ width: (Number((value < BigInt(0) ? -value : value) * BigInt(10000) / max) / 100) + "%" }} /></div>
            {amount(decimal(value))}
          </div>)}</div> : <p className="finance-no-flow">{t("finance.noCashFlow")}</p>}
        </div>
      </section>
    </div>
    <Link href={tabHref("reports")} className={"finance-book-check " + (balanced ? "is-balanced" : "has-difference")}>
      <CheckIcon size={20} /><div><strong>{t(balanced ? "finance.booksBalanced" : "finance.booksNeedReview")}</strong><p>{t("finance.booksCheckHint")}</p></div>
      <span>{t("finance.viewReport")}</span>
    </Link>
  </>;
}
