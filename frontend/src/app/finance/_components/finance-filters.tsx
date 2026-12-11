"use client";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Select from "react-select";
import { AppDateInput } from "../../_components/app-date-input";
import { useI18n } from "../../_i18n/provider";
import { displayDate, periodPreset, queryDefaults, type Account } from "../_lib/finance";
type Query = typeof queryDefaults;
type Props = { query: Query; tab: string; accounts: Account[]; onChange: (changes: Partial<Query>) => void };
export function FinanceFilters({ query, tab, accounts, onChange }: Props) {
  const { t, locale } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState(query.q);
  const changeRef = useRef(onChange);
  useEffect(() => { changeRef.current = onChange; }, [onChange]);
  useEffect(() => { setSearch(query.q); }, [query.q]);
  useEffect(() => {
    if (search === query.q) return;
    const timer = setTimeout(() => changeRef.current({ q: search }), 300);
    return () => clearTimeout(timer);
  }, [search, query.q]);
  if (tab === "settings") return null;
  const hasSearch = !["dashboard", "planning"].includes(tab);
  const hasAccount = ["journals", "reports"].includes(tab);
  const hasState = tab === "journals" && !query.accountId && query.visibility !== "deleted";
  const hasAging = ["receivable", "payable"].includes(tab);
  const count = [query.from, query.to, hasAccount && query.accountId, hasState && query.state, hasAging && query.aging].filter(Boolean).length;
  const preset = ["all", "thisMonth", "lastMonth"].find((key) => {
    const range = periodPreset(key);
    return range.from === query.from && range.to === query.to;
  }) || "custom";
  const options = accounts.map((a) => ({ value: a._id, label: a.code + " · " + a.name }));
  const label = (key: string) => t("finance." + key);
  return <section className="finance-filters erp-panel print:hidden" aria-label={label("filters")}>
    <div className="finance-filter-toolbar">
      {hasSearch ? <label className="finance-search">
        <Search aria-hidden="true" size={18} />
        <input aria-label={label("search")} placeholder={label(tab === "accounts" ? "searchAccounts" : "searchTransactions")}
          value={search} onChange={(e) => setSearch(e.target.value)} />
        {search && <button type="button" aria-label={label("clearSearch")} onClick={() => { setSearch(""); onChange({ q: "" }); }}><X size={16} /></button>}
      </label> : <div className="finance-period-label"><span>{label("reportingPeriod")}</span></div>}
      <div className="flex flex-wrap items-center gap-2">
        {tab !== "accounts" && <label className="sr-only" htmlFor="finance-period">{label("reportingPeriod")}</label>}
        {tab !== "accounts" && <select id="finance-period" className="erp-field finance-preset" value={preset}
          onChange={(e) => { if (e.target.value === "custom") setExpanded(true); else onChange(periodPreset(e.target.value)); }}>
          {["all", "thisMonth", "lastMonth", "custom"].map((key) => <option key={key} value={key}>{label("period." + key)}</option>)}
        </select>}
        <button className="erp-button" type="button" aria-expanded={expanded} aria-controls="finance-advanced-filters" onClick={() => setExpanded((v) => !v)}>
          <SlidersHorizontal size={16} />{label("filters")}{count > 0 && <span className="finance-filter-count">{count}</span>}
        </button>
        {(query.q || count > 0 || query.includeChildren === "true") && <button className="finance-text-button" type="button" onClick={() => onChange({
          q: "", from: "", to: "", accountId: "", state: "", aging: "", includeChildren: "false",
        })}>{label("resetFilters")}</button>}
      </div>
    </div>
    {expanded && <div id="finance-advanced-filters" className="finance-advanced-filters">
      {(tab === "accounts" ? ["to"] as const : ["from", "to"] as const).map((key) => <label className="grid gap-2 text-sm" key={key}>
        <span>{label(tab === "accounts" ? "balanceAsOf" : key)}</span>
        <AppDateInput className="erp-field w-full" value={query[key]} onValueChange={(value) => onChange({ [key]: value })} />
      </label>)}
      {hasAccount && <label className="grid gap-2 text-sm"><span>{label("accountId")}</span>
        <Select inputId="finance-filter-account" aria-label={label("accountId")} classNamePrefix="finance-select"
          options={options} value={options.find((a) => a.value === query.accountId) || null}
          onChange={(option) => onChange({ accountId: option?.value || "", includeChildren: "false" })}
          placeholder={label("all")} noOptionsMessage={() => label("empty")} isClearable isSearchable />
      </label>}
      {hasState && <label className="grid gap-2 text-sm"><span>{label("state")}</span>
        <select className="erp-field w-full" value={query.state} onChange={(e) => onChange({ state: e.target.value })}>
          <option value="">{label("all")}</option>
          {["draft", "posted", "reversed"].map((s) => <option value={s} key={s}>{label("state." + s)}</option>)}
        </select>
      </label>}
      {hasAging && <label className="grid gap-2 text-sm"><span>{label("dueStatus")}</span>
        <select className="erp-field w-full" value={query.aging} onChange={(e) => onChange({ aging: e.target.value })}>
          <option value="">{label("all")}</option>
          <option value="overdue">{label("overdueBalance")}</option>
          <option value="notDue">{label("notYetDue")}</option>
        </select>
      </label>}
    </div>}
    {(query.from || query.to || query.state || query.accountId || (hasAging && query.aging)) && <div className="finance-filter-summary">
      <span>{label("showing")}</span>
      {(query.from || query.to) && <span className="finance-filter-chip">
        {query.from ? displayDate(query.from, locale) : label("beginning")} — {query.to ? displayDate(query.to, locale) : label("latest")}
        <button type="button" aria-label={label("clearDates")} onClick={() => onChange({ from: "", to: "" })}><X size={13} /></button>
      </span>}
      {query.accountId && <span className="finance-filter-chip">{accounts.find((a) => a._id === query.accountId)?.name}
        <button type="button" aria-label={label("clearAccount")} onClick={() => onChange({ accountId: "", includeChildren: "false" })}><X size={13} /></button>
      </span>}
      {query.state && <span className="finance-filter-chip">{label("state." + query.state)}
        <button type="button" aria-label={label("clearState")} onClick={() => onChange({ state: "" })}><X size={13} /></button>
      </span>}
      {hasAging && query.aging && <span className="finance-filter-chip">{label(query.aging === "overdue" ? "overdueBalance" : "notYetDue")}
        <button type="button" aria-label={label("clearDueStatus")} onClick={() => onChange({ aging: "" })}><X size={13} /></button>
      </span>}
    </div>}
  </section>;
}
