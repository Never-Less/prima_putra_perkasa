"use client";
import Link from "next/link";
import { BookOpen, ChevronDown, LayoutDashboard, ListTree, BarChart3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../_i18n/provider";
import { tabs } from "../_lib/finance";
type Props = { tab: string; href: (tab: string) => string; onNavigate: (href: string) => void };
export function FinanceNavigation({ tab, href, onNavigate }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState("");
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const outside = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(""); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") {
      const trigger = root.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');
      setOpen("");
      trigger?.focus();
    } };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
  }, []);
  const label = (key: string) => t("finance.tab." + key);
  const direct = (key: string, Icon: typeof BookOpen) => <Link href={href(key)} aria-current={tab === key ? "page" : undefined} onClick={() => setOpen("")}>
    <Icon size={16} aria-hidden="true" />{label(key)}
  </Link>;
  const group = (key: string, keys: string[]) => {
    const selected = keys.includes(tab);
    return <div className="finance-nav-group">
      <button type="button" aria-expanded={open === key} aria-controls={"finance-nav-" + key} data-active={selected}
        onClick={() => setOpen((value) => value === key ? "" : key)}>{selected ? label(tab) : t("finance.navGroup." + key)}<ChevronDown size={15} /></button>
      {open === key && <div className="finance-nav-menu" id={"finance-nav-" + key}>
        {keys.map((item) => <Link key={item} href={href(item)} aria-current={tab === item ? "page" : undefined} onClick={() => setOpen("")}>{label(item)}</Link>)}
      </div>}
    </div>;
  };
  return <nav ref={root} aria-label={t("finance.workspace")}>
    <div className="finance-nav">
      {direct("dashboard", LayoutDashboard)}{direct("accounts", ListTree)}{direct("journals", BookOpen)}
      {group("operations", ["receivable", "payable", "bank"])}{direct("reports", BarChart3)}{group("more", ["planning", "settings"])}
    </div>
    <label className="finance-mobile-nav"><span>{t("finance.navigateTo")}</span>
      <select className="erp-field" value={tab} onChange={(event) => {
        const destination = href(event.currentTarget.value);
        setOpen("");
        onNavigate(destination);
      }}>
        {tabs.map((item) => <option key={item} value={item}>{label(item)}</option>)}
      </select>
    </label>
  </nav>;
}
