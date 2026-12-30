"use client";
import { LoadingLabel } from "../../_components/api-loading-state";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "../../_i18n/provider";
import { dataProvider } from "../../_lib/admin-data";
import { exportCsv, money } from "../_lib/finance";
type Statement = { partyName: string; opening: string; movement: string; closing: string; rows: { journalId: string; postingDate: string; reference: string; description: string; amount: string; balance: string }[] };
export function PartyStatement({ kind, partyId, from, to, journalHref }: { kind: string; partyId: string; from: string; to: string; journalHref: (id: string) => string }) {
  const { t, locale } = useI18n(), [data, setData] = useState<Statement | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    dataProvider.request<Statement>(`/api/finance/party-statements/${kind}/${partyId}?${new URLSearchParams({ from, to })}`, { cache: "no-store" }).then((value) => { if (active) setData(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [kind, partyId, from, to]);
  if (failed) return <p role="alert">{t("finance.error.server.failed")}</p>;
  if (!data) return <p role="status">{<LoadingLabel />}</p>;
  return <div className="space-y-4"><h3 className="font-semibold">{data.partyName}</h3><p>{from || t("finance.beginning")} — {to || t("finance.latest")}</p>
    <div className="grid gap-4 sm:grid-cols-3">{(["opening", "movement", "closing"] as const).map((key) => <div key={key}><p className="text-sm text-slate-500">{t("finance." + key)}</p><p className="font-semibold">Rp {money(data[key], locale)}</p></div>)}</div>
    <button type="button" className="erp-button" onClick={() => exportCsv([[data.partyName], [t("finance.opening"), data.opening], ["postingDate", "reference", "description", "amount", "balance"], ...data.rows.map((row) => [row.postingDate, row.reference, row.description, row.amount, row.balance]), [t("finance.closing"), data.closing]], `statement-${partyId}.csv`)}>{t("finance.export")}</button>
    <div className="finance-table-scroll"><table className="w-full"><thead><tr>{["postingDate", "reference", "description", "amount", "balance"].map((key) => <th key={key} className="text-left">{t("finance." + key)}</th>)}</tr></thead><tbody>{data.rows.map((row) => <tr key={row.journalId}><td>{row.postingDate}</td><td><Link className="text-blue-600" href={journalHref(row.journalId)}>{row.reference}</Link></td><td>{row.description}</td><td>{money(row.amount, locale)}</td><td>{money(row.balance, locale)}</td></tr>)}</tbody></table></div>
  </div>;
}
