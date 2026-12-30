"use client";

import { ChevronDown, ListFilterPlus, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useViewPreference } from "../_hooks/use-view-preference";
import { useI18n } from "../_i18n/provider";

type FilterProps<T extends Record<string, string>> = {
  applied: T;
  draft: T;
  fields: { key: keyof T & string; label: string; input: ReactNode }[];
  onRemove: (key: keyof T & string) => void;
  onReset: () => void;
};

export function CompactFilters<T extends Record<string, string>>({
  fields, applied, draft, onRemove, onReset,
}: FilterProps<T>) {
  const { t } = useI18n();
  const [chosen, setChosen] = useViewPreference<string[]>("filterFields", []);
  const [collapsed, setCollapsed] = useState(false);
  const active = fields.filter(({ key }) => applied[key]);
  const visible = fields.filter(({ key }) => chosen.includes(key) || draft[key] || applied[key]);
  const available = fields.filter(field => !visible.includes(field));

  return (
    <div className="flex flex-wrap items-end gap-2 text-sm">
      {available.length > 0 && (
        <div className="relative">
          <ListFilterPlus aria-hidden className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2" />
          <select aria-label={t("view.addFilter")} value="" className="erp-field max-w-[65vw] cursor-pointer pl-8 pr-2"
            onChange={event => {
              setChosen([...visible.map(field => field.key), event.target.value]);
              setCollapsed(false);
            }}>
            <option value="" disabled>{t("view.addFilter")}</option>
            {available.map(field => <option key={field.key} value={field.key}>{field.label}</option>)}
          </select>
        </div>
      )}
      {visible.length > 0 && <>
        <button type="button" className="erp-button" aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}>
          <ChevronDown className={collapsed ? "size-4" : "size-4 rotate-180"} />
          {t("view.activeFilters", { count: active.length })}
        </button>
        {collapsed ? active.map(({ key, label }) => (
          <span key={key} className="self-center rounded-md bg-sky-500/10 px-2 py-1 text-xs">{label}</span>
        )) : visible.map(({ key, label, input }) => (
          <div key={key} className="relative w-full min-w-0 sm:w-48">
            <label className="block text-xs font-medium">
              <span className="block truncate pr-6" title={label}>{label}</span>
              {input}
            </label>
            <button type="button" className="absolute -top-1 right-0 grid size-6 place-items-center rounded hover:bg-red-500/10 hover:text-red-500"
              aria-label={t("view.removeFilter") + " " + label}
              onClick={() => {
                setChosen(visible.filter(field => field.key !== key).map(field => field.key));
                onRemove(key);
              }}><X size={14} /></button>
          </div>
        ))}
        {!collapsed && <button type="submit" className="erp-button erp-button-primary">{t("common.applyFilter")}</button>}
        <button type="button" className="erp-button" onClick={() => {
          setChosen([]); setCollapsed(false); onReset();
        }}>{t("common.resetFilter")}</button>
      </>}
    </div>
  );
}
