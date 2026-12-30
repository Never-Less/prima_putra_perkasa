"use client";

import {
  Children, cloneElement, isValidElement, useRef, useState,
  type ReactNode, type CSSProperties,
} from "react";
import { useResourceContext } from "ra-core";
import { useExportAccess } from "../_hooks/use-export-access";
import { useI18n } from "../_i18n/provider";
import { dataProvider } from "../_lib/admin-data";
import { ConfirmationModal } from "./confirmation-modal";
import { useTableLayout, type ColumnOption } from "./list-view-header";

type Props = {
  columns: ColumnOption[];
  hidden: string[];
  rows: { id: string }[];
  children: ReactNode;
  className: string;
  selectable?: boolean;
  onArchived?: (ids: string[], reason: string) => void;
  archivedIds?: string[];
};

function csvCell(text: string) {
  const value = text.trim();
  const safe = /^[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function elements(children: ReactNode) {
  return Children.toArray(children).filter(child =>
    isValidElement<{ children?: ReactNode; style?: CSSProperties; colSpan?: number }>(child)
  );
}

export function ManagedTable({ columns, hidden, rows, children, className, selectable = true,
  archivedIds = [], onArchived }: Props) {
  const { t } = useI18n();
  const resource = useResourceContext();
  const canExport = useExportAccess();
  const { ordered, widths, dense, wrap } = useTableLayout(columns);
  const visible = ordered.filter(column => column.locked || !hidden.includes(column.key));
  const table = useRef<HTMLTableElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState(0);
  const ids = rows.map(row => row.id);
  const checked = ids.filter(id => selected.includes(id));
  const pending = checked.filter(id => !archivedIds.includes(id));
  const showSelection = selectable && canExport;
  const parts = elements(children);
  const cols = elements(parts.find(child => child.type === "colgroup")?.props.children);
  const sizes = visible.map(column => widths[column.key] ||
    Number.parseInt(String(cols[column.index - 1]?.props.style?.width || (column.key === "lines" ? "360" : "160")), 10));
  const totalWidth = sizes.reduce((sum, width) => sum + width, showSelection ? 44 : 0);

  function exportSelection() {
    if (!table.current || !canExport) return;
    const indexes = visible.flatMap((column, index) =>
      ["action", "photo"].includes(column.key) ? [] : [index]);
    const lines = [indexes.map(index => csvCell(visible[index].label)).join(",")];
    Array.from(table.current.tBodies[0].rows).forEach((row, index) => {
      if (!checked.includes(ids[index])) return;
      lines.push(indexes.map(i => csvCell(row.cells[i + 1]?.innerText || "")).join(","));
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF", lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    link.download = (resource || "data") + ".csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function archive() {
    if (!onArchived || !reason.trim() || busy) return;
    setBusy(true);
    const done: string[] = [];
    // Each order uses the normal audited endpoint. Stop on failure and keep the rest selected.
    try {
      for (const id of pending) {
        await dataProvider.update("purchase-orders", {
          id, previousData: { id }, data: { workflowStatus: "archived", statusReason: reason.trim() },
        });
        done.push(id);
      }
      setReason("");
      setFailed(0);
    } catch {
      setFailed(pending.length - done.length);
    } finally {
      onArchived(done, reason.trim());
      setSelected(pending.filter(id => !done.includes(id)));
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <>
      {showSelection && checked.length > 0 && (
        <div className="sticky left-0 flex flex-wrap items-center gap-2 p-2 text-sm">
          <span>{t("view.selected", { count: checked.length })}</span>
          <button type="button" className="erp-button" onClick={exportSelection}>{t("view.export")}</button>
          {onArchived && pending.length > 0 && <button type="button" className="erp-button"
            onClick={() => setConfirming(true)}>{t("view.archive")}</button>}
          <button type="button" className="erp-button" onClick={() => { setSelected([]); setFailed(0); }}>{t("view.clear")}</button>
          {failed > 0 && <span role="alert">{t("view.failed", { count: failed })}</span>}
        </div>
      )}
      <table ref={table} className={className} data-dense={dense} data-wrap={wrap}
        style={{ minWidth: totalWidth, width: "100%", tableLayout: "fixed" }}>
        <colgroup>
          {showSelection && <col style={{ width: 44 }} />}
          {visible.map((column, index) => <col key={column.key} style={{ width: sizes[index] }} />)}
        </colgroup>
        {parts.filter(part => part.type !== "colgroup").map(part => {
          const header = part.type === "thead";
          const Cell = header ? "th" : "td";
          return cloneElement(part, {}, elements(part.props.children).map((row, index) => {
            const cells = elements(row.props.children);
            if (cells.length === 1 && cells[0].props.colSpan) {
              return cloneElement(row, {}, cloneElement(cells[0], { colSpan: visible.length + Number(showSelection) }));
            }
            const id = ids[index];
            return cloneElement(row, {},
              showSelection && <Cell key="select" className="text-center" onClick={e => e.stopPropagation()}
                onKeyDown={e => e.stopPropagation()}>
                <input type="checkbox" disabled={busy || !ids.length} className="size-4 align-middle"
                  aria-label={header ? t("view.all") : t("view.select") + " " + (index + 1)}
                  checked={header ? !!ids.length && checked.length === ids.length : checked.includes(id)}
                  onChange={event => {
                    const enabled = event.target.checked;
                    if (header) setSelected(enabled ? ids : []);
                    else setSelected(enabled ? [...checked, id] : checked.filter(key => key !== id));
                  }} />
              </Cell>,
              visible.map(column => column.valueAt ? (
                <Cell key={column.key} className="whitespace-pre-line break-words px-3 py-2 text-left align-top">
                  {header ? column.label : column.valueAt(index)}
                </Cell>
              ) : cells[column.index - 1])
            );
          }));
        })}
      </table>
      {onArchived && <ConfirmationModal isOpen={confirming} title={t("view.archive")}
        description={t("view.confirm", { count: pending.length })}
        confirmLabel={t("view.archive")} cancelLabel={t("view.cancel")} isLoading={busy}
        confirmDisabled={!reason.trim() || !pending.length} onConfirm={archive} onCancel={() => setConfirming(false)}>
        <label className="block text-sm">{t("salesOrderDashboard.archiveReason")} *
          <textarea required maxLength={500} value={reason} disabled={busy} className="erp-field mt-2 block w-full p-2"
            onChange={event => setReason(event.target.value)} />
        </label>
      </ConfirmationModal>}
    </>
  );
}
