"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Plus } from "lucide-react";
import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { useViewPreference } from "../_hooks/use-view-preference";
import { useI18n } from "../_i18n/provider";

type ListViewHeaderProps = {
  title: string;
  addLabel?: string;
  onAdd?: () => void;
};

type ListSortControlProps = {
  sortValue?: string;
  sortOptions?: Array<{
    value: string;
    label: string;
  }>;
  onSortChange?: (value: string) => void;
};

export type ColumnOption = {
  key: string;
  label: string;
  index: number;
  locked?: boolean;
  defaultHidden?: boolean;
  valueAt?: (index: number) => string;

};

type ColumnSettingsMenuProps = {
  columns: ColumnOption[];
  hiddenColumns: string[];
  onHiddenColumnsChange: (columns: string[]) => void;
};

export function useTableLayout(columns: ColumnOption[]) {
  const [order, setOrder] = useViewPreference<string[]>("order", []);
  const [widths, setWidths] = useViewPreference<Record<string, number>>("widths", {});
  const [wrap, setWrap] = useViewPreference("wrap", false);
  const [dense, setDense] = useViewPreference("dense", false);
  const ordered = [...columns].sort((a, b) => {
    const position = (column: ColumnOption) => {
      const index = order.indexOf(column.key);
      return index < 0 ? order.length + column.index : index;
    };
    return position(a) - position(b);
  });
  function move(index: number, delta: number) {
    const keys = ordered.map(column => column.key);
    keys.splice(index + delta, 0, ...keys.splice(index, 1));
    setOrder(keys);
  }
  return { wrap, setWrap, ordered, move, setOrder, widths, setWidths, dense, setDense };
}

type SortableHeaderProps = {
  label: string;
  sortValue?: string;
  ascValue?: string;
  descValue?: string;
  onSortChange?: (value: string) => void;
};

function useDismissibleMenu(isOpen: boolean, setIsOpen: Dispatch<SetStateAction<boolean>>) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, setIsOpen]);

  return containerRef;
}

export function ListViewHeader({
  title,
  addLabel,
  onAdd,
}: ListViewHeaderProps) {
  const { t } = useI18n();

  return (
    <section className="pb-3">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h1 className="min-w-0 truncate text-lg font-semibold leading-tight text-slate-950 dark:text-slate-50 sm:text-xl">
          {title}
        </h1>

        <div className="flex shrink-0 items-center justify-end">
          {onAdd ? (
            <button
              type="button"
              onClick={onAdd}
              className="erp-button erp-button-primary h-8 px-2.5"
            >
              <Plus aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">{addLabel || t("common.newData")}</span>
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function ListSortControl({ sortValue, sortOptions = [], onSortChange }: ListSortControlProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useDismissibleMenu(isOpen, setIsOpen);

  if (sortOptions.length === 0 || sortValue === undefined || !onSortChange) {
    return null;
  }

  const selectedLabel = sortOptions.find((option) => option.value === sortValue)?.label || t("common.sort");

  return (
    <div ref={containerRef} className="relative flex justify-end">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="erp-icon-button"
        aria-label={t("common.sort")}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title={`${t("common.sort")}: ${selectedLabel}`}
      >
        <ArrowUpDown aria-hidden="true" className="h-4 w-4" />
      </button>

      {isOpen ? (
        <div
          className="erp-menu absolute right-0 top-11 z-20 w-56 py-1"
          role="menu"
        >
          {sortOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                onSortChange(option.value);
                setIsOpen(false);
              }}
              className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-900 ${
                option.value === sortValue
                  ? "font-semibold text-slate-950 dark:text-slate-50"
                  : "text-slate-600 dark:text-slate-300"
              }`}
              role="menuitem"
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ColumnSettingsMenu({
  columns,
  hiddenColumns,
  onHiddenColumnsChange,
}: ColumnSettingsMenuProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useDismissibleMenu(isOpen, setIsOpen);

  const [search, setSearch] = useState("");
  const { wrap, setWrap, ordered, move, setOrder, widths, setWidths, dense, setDense } = useTableLayout(columns);
  const [mobileTable, setMobileTable] = useViewPreference("mobileTable", false);
  const toggleColumn = (key: string) => {
    if (hiddenColumns.includes(key)) {
      onHiddenColumnsChange(hiddenColumns.filter((columnKey) => columnKey !== key));
      return;
    }

    onHiddenColumnsChange([...hiddenColumns, key]);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="erp-button gap-2 px-3"
        aria-label={t("view.configure")}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title={t("view.configure")}
      >
        <Columns3 aria-hidden="true" className="h-4 w-4" /> {t("view.configure")}
      </button>

      {isOpen ? (
        <div className="erp-menu absolute right-0 top-11 z-30 max-h-[65vh] w-[min(23rem,85vw)] overflow-auto p-3">
          <label className="flex items-center gap-2 pb-2 text-sm md:hidden">
            <input type="checkbox" checked={mobileTable} onChange={event => setMobileTable(event.target.checked)} />
            {t("view.mobile")}
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" checked={dense} onChange={event => setDense(event.target.checked)} />
            {t("view.dense")}
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" checked={wrap} onChange={event => setWrap(event.target.checked)} />
            {t("view.wrap")}
          </label>
          <div className="sticky top-0 z-10 flex gap-2 bg-[var(--surface)] py-2">
            <input type="search" className="erp-field min-w-0 flex-1 px-2" placeholder={t("view.find")}
              aria-label={t("view.find")} value={search} onChange={event => setSearch(event.target.value)} />
            <button type="button" className="erp-button px-2" onClick={() => {
              onHiddenColumnsChange([]); if (window.matchMedia("(max-width: 767px)").matches) setMobileTable(true);
            }}>{t("view.showAll")}</button>
          </div>
          {ordered.map((column, index) => !column.label.toLowerCase().includes(search.trim().toLowerCase()) ? null : (
            <div key={column.key} className="flex items-center gap-1 border-t border-slate-200 py-2 text-sm dark:border-slate-700">
              <label className="flex min-w-0 flex-1 items-center gap-2">
                <input type="checkbox" checked={!hiddenColumns.includes(column.key)} disabled={column.locked}
                  onChange={() => { if (column.valueAt && hiddenColumns.includes(column.key) && window.matchMedia("(max-width: 767px)").matches) setMobileTable(true); toggleColumn(column.key); }} />
                <span className="truncate" title={column.label}>{column.label}</span>
              </label>
              <button type="button" className="p-1 disabled:opacity-30" disabled={!index}
                aria-label={t("view.up") + " " + column.label} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
              <button type="button" className="p-1 disabled:opacity-30" disabled={index === ordered.length - 1}
                aria-label={t("view.down") + " " + column.label} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
              <input type="number" min={64} max={800} step={1} placeholder="px"
                className="erp-field w-20 p-1" aria-label={t("view.width") + " " + column.label}
                defaultValue={widths[column.key] ?? ""} onBlur={event => {
                  const width = event.target.value ? Math.max(64, Math.min(800, Number(event.target.value))) : 0;
                  event.target.value = width ? String(width) : "";
                  setWidths({ ...widths, [column.key]: width });
                }} />
            </div>
          ))}
          <button type="button" className="erp-button sticky bottom-0 mt-2 w-full" onClick={() => {
            setSearch(""); setWrap(false); setOrder([]); setWidths({}); setDense(false); setMobileTable(false); onHiddenColumnsChange(columns.filter(column => column.valueAt || column.defaultHidden).map(column => column.key)); setIsOpen(false);
          }}>{t("view.reset")}</button>
        </div>
      ) : null}
    </div>
  );
}

export function SortableHeader({
  label,
  sortValue,
  ascValue,
  descValue,
  onSortChange,
}: SortableHeaderProps) {
  if (!ascValue || !descValue || !onSortChange) {
    return <span>{label}</span>;
  }

  const isAsc = sortValue === ascValue;
  const isDesc = sortValue === descValue;
  const nextValue = isDesc ? ascValue : descValue;

  return (
    <button
      type="button"
      onClick={() => onSortChange(nextValue)}
      className="inline-flex max-w-full items-center gap-1 text-left font-medium text-inherit"
    >
      <span className="truncate">{label}</span>
      {isAsc ? (
        <ArrowUp aria-hidden="true" className="h-3.5 w-3.5 text-slate-700 dark:text-slate-100" />
      ) : isDesc ? (
        <ArrowDown aria-hidden="true" className="h-3.5 w-3.5 text-slate-700 dark:text-slate-100" />
      ) : (
        <ArrowUpDown aria-hidden="true" className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600" />
      )}
    </button>
  );
}
