"use client";

import { Bookmark, Trash2 } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useI18n } from "../_i18n/provider";
import { useViewPreference } from "../_hooks/use-view-preference";

type View = { name: string; query: string };
const lists = new Set(["/customer", "/salesOrder", "/invoice", "/suratJalan", "/supplier",
  "/user", "/pembelian", "/priceList", "/salesOrderDashboard", "/dashboardFinance",
  "/dashboardPenjualan", "/finance", "/hutangSupplier", "/tagihanBelumDibayar",
  "/laporanKeuangan", "/pembayaranAllCustomer", "/rekapTagihanPembayaranPabrik"]);

export function SavedViews() {
  const path = usePathname();
  const params = useSearchParams();
  const [views, setViews] = useViewPreference<View[]>("filters", []);
  const [name, setName] = useState("");
  const { t } = useI18n();
  if (!lists.has(path) || ["item", "bulk", "detail", "id"].some(key => params.has(key))) return null;
  const duplicate = views.some(view => view.name.toLowerCase() === name.trim().toLowerCase());

  return (
    <details className="mx-auto max-w-[96rem] px-4 pt-3 text-sm print:hidden">
      <summary className="erp-button inline-flex w-fit cursor-pointer items-center gap-2">
        <Bookmark size={15} />{t("view.views")} ({views.length})
      </summary>
      <div className="erp-panel mt-2 flex flex-wrap items-center gap-3 p-3">
        <form className="flex flex-wrap items-center gap-2" onSubmit={event => {
          event.preventDefault();
          if (!name.trim() || duplicate) return;
          const query = new URLSearchParams(window.location.search);
          query.delete("returnTo");
          setViews([...views, { name: name.trim(), query: query.toString() }]);
          setName("");
        }}>
          <input className="erp-field px-3 py-2" maxLength={60} required value={name}
            placeholder={t("view.name")} aria-label={t("view.name")} onChange={e => setName(e.target.value)} />
          <button className="erp-button erp-button-primary" disabled={!name.trim() || duplicate}>{t("view.save")}</button>
          {duplicate && <span role="alert">{t("view.already")}</span>}
        </form>
        {!views.length && <span className="text-slate-500">{t("view.empty")}</span>}
        {views.map(view => (
          <span key={view.name} className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700">
            <a className="px-3 py-2 text-blue-700 dark:text-blue-300" href={path + "?" + view.query}>{view.name}</a>
            <button type="button" className="p-2" aria-label={t("view.remove") + " " + view.name}
              onClick={() => setViews(views.filter(item => item.name !== view.name))}><Trash2 size={14} /></button>
          </span>
        ))}
      </div>
    </details>
  );
}
