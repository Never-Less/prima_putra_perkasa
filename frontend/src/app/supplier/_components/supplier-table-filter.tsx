"use client";

import { useMemo } from "react";
import { ManagedTable } from "../../_components/managed-table";
import { useViewPreference } from "../../_hooks/use-view-preference";
import {
  ColumnSettingsMenu,
  ListSortControl,
  SortableHeader,
} from "../../_components/list-view-header";
import { PaginationControls } from "../../_components/pagination-controls";
import { DebouncedFilterInput } from "../../_components/debounced-filter-input";
import { type ServerPaginationMeta } from "../../_lib/pagination";
import { type SupplierFilter, type SupplierItem } from "../_lib/supplier";
import { useI18n } from "../../_i18n/provider";
import { onboardingStatuses } from "../_lib/supplier-onboarding";
import { useFilterDraft } from "../../_hooks/use-filter-draft";
import { lines, useColumnFormats, useDocumentColumns } from "../../_components/document-columns";
import { CompactFilters } from "../../_components/compact-filters";

type SupplierTableFilterProps = {
  rows: SupplierItem[];
  filter: SupplierFilter;
  filteredCount: number;
  pagination: ServerPaginationMeta;
  selectedId?: string;
  sortValue?: string;
  sortOptions?: Array<{ value: string; label: string }>;
  onSelectRow?: (row: SupplierItem) => void;
  onSortChange?: (value: string) => void;
  onFilterChange: <K extends keyof SupplierFilter>(key: K, value: SupplierFilter[K]) => void;
  onResetFilter: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

const clampedCellClassName = "truncate";

export function SupplierTableFilter({
  rows,
  filter,
  filteredCount,
  pagination,
  selectedId,
  sortValue,
  sortOptions = [],
  onSelectRow,
  onSortChange,
  onFilterChange,
  onResetFilter,
  onPageChange,
  onPageSizeChange,
}: SupplierTableFilterProps) {
  const { t } = useI18n();
  const { draftFilter, updateDraftFilter, removeDraftFilter, applyDraftFilter, resetDraftFilter } =
    useFilterDraft(filter, onFilterChange, onResetFilter);
  const filterPlaceholder = (fieldKey: string) => t(fieldKey);
  const baseColumns = useMemo(
    () => [
      { key: "action", label: t("common.action"), index: 1, locked: true },
      { key: "namaSupplier", label: t("field.namaSupplier"), index: 2 },
      { key: "hutang", label: t("field.hutang"), index: 3 },
      { key: "lamaHutang", label: t("field.lamaHutang"), index: 4 },
      { key: "alamatTerisi", label: t("supplier.table.addressFilled"), index: 5 },
      { key: "onboardingStatus", label: t("supplierOnboarding.statusLabel"), index: 6 },
    ],
    [t]
  );
  const [mobileTable] = useViewPreference("mobileTable", false);
  const { date, yesNo } = useColumnFormats();
  const { columns, hiddenColumns, setHiddenColumns } = useDocumentColumns(baseColumns, rows, [
    ["legal", t("view.legal"), r => r.legalCompanyName],
    ["type", t("view.type"), r => r.supplierTypeOther || r.supplierType],
    ["alamat", t("field.alamat"), r => r.alamat],
    ["npwp", t("field.npwp"), r => r.npwp],
    ["pic", t("view.pic"), r => r.picName],
    ["phone", t("view.phone"), r => r.phone],
    ["whatsapp", t("view.whatsapp"), r => r.whatsapp],
    ["email", t("view.email"), r => r.email],
    ["categories", t("view.category"), r => lines(r.productCategories)],
    ["brands", t("view.brands"), r => lines(r.productBrands)],
    ["notes", t("field.note"), r => r.notes],
    ["documents", t("view.documents"), r => lines(r.documents.map(d => d.name))],
    ["links", t("view.links"), r => lines(r.documentLinks.map(d => d.label + " · " + d.url))],
    ["active", t("view.active"), r => yesNo(r.isActive)],
    ["createdAt", t("view.created"), r => date(r.createdAt)],
    ["updatedAt", t("view.updated"), r => date(r.updatedAt)],
  ]);
  const isColumnVisible = (key: string) => !hiddenColumns.includes(key);

  return (
    <section className="ppp-list-view ppp-supplier-list space-y-4 rounded-xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("supplier.table.title")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <ListSortControl sortValue={sortValue} sortOptions={sortOptions} onSortChange={onSortChange} />
          <ColumnSettingsMenu
            columns={columns}
            hiddenColumns={hiddenColumns}
            onHiddenColumnsChange={setHiddenColumns}
          />
        </div>
      </div>

      <form onSubmit={applyDraftFilter}>
        <CompactFilters applied={filter} draft={draftFilter} onReset={resetDraftFilter}
          onRemove={removeDraftFilter}
          fields={[
            { key: "onboardingStatus", label: t("supplierOnboarding.statusLabel"), input: (
              <select value={draftFilter.onboardingStatus} onChange={(event) => updateDraftFilter("onboardingStatus", event.target.value)} className="erp-field mt-1 w-full"><option value="">{t("common.all")}</option>{onboardingStatuses.map((status) => <option key={status} value={status}>{t(`supplierOnboarding.status.${status}`)}</option>)}</select>
            ) },
            { key: "namaSupplier", label: t("field.namaSupplier"), input: (
              <DebouncedFilterInput
                value={draftFilter.namaSupplier}
                onValueChange={(value) => updateDraftFilter("namaSupplier", value)}
                placeholder={filterPlaceholder("field.namaSupplier")}
                className="mt-1 w-full rounded-lg border border-transparent bg-slate-100 px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400 dark:bg-slate-900 dark:text-slate-100"
              />
            ) },
            { key: "hutang", label: t("field.hutang"), input: (
              <select
                value={draftFilter.hutang}
                onChange={(event) =>
                  updateDraftFilter("hutang", event.target.value as SupplierFilter["hutang"])
                }
                className="mt-1 w-full rounded-lg border border-transparent bg-slate-100 px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">{t("common.all")}</option>
                <option value="true">{t("common.true")}</option>
                <option value="false">{t("common.false")}</option>
              </select>
            ) },
            { key: "lamaHutangMin", label: t("field.lamaHutangMin"), input: (
              <DebouncedFilterInput
                type="number"
                min={0}
                value={draftFilter.lamaHutangMin}
                onValueChange={(value) => updateDraftFilter("lamaHutangMin", value)}
                placeholder={filterPlaceholder("field.lamaHutangMin")}
                className="mt-1 w-full rounded-lg border border-transparent bg-slate-100 px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400 dark:bg-slate-900 dark:text-slate-100"
              />
            ) },
            { key: "lamaHutangMax", label: t("field.lamaHutangMax"), input: (
              <DebouncedFilterInput
                type="number"
                min={0}
                value={draftFilter.lamaHutangMax}
                onValueChange={(value) => updateDraftFilter("lamaHutangMax", value)}
                placeholder={filterPlaceholder("field.lamaHutangMax")}
                className="mt-1 w-full rounded-lg border border-transparent bg-slate-100 px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400 dark:bg-slate-900 dark:text-slate-100"
              />
            ) },
          ]}
        />
      </form>

      <div className={mobileTable ? "hidden" : "space-y-3 md:hidden"}>
        {rows.length === 0 ? (
          <div className="rounded-xl border border-sky-200 bg-white px-4 py-5 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {t("common.noData")}
          </div>
        ) : (
          rows.map((row) => {
            const isSelected = selectedId === row.id;

            return (
              <article
                key={row.id}
                className={`rounded-xl border bg-white p-4 shadow-sm ${
                  isSelected
                    ? "border-sky-300 bg-sky-50/80 dark:border-sky-700 dark:bg-sky-950/35"
                    : "border-sky-100 dark:border-slate-800 dark:bg-slate-900"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {isColumnVisible("namaSupplier") ? (
                      <p className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">{row.namaSupplier || "-"}</p>
                    ) : null}
                    <p className="mt-1 text-xs uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{t("nav.supplier")}</p>
                  </div>
                  {isColumnVisible("hutang") ? <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      row.hutang ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {row.hutang ? t("common.true") : t("common.false")}
                  </span> : null}
                </div>

                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  {isColumnVisible("lamaHutang") ? <div>
                    <dt className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{t("field.lamaHutang")}</dt>
                    <dd className="mt-1 text-slate-700 dark:text-slate-200">{row.hutang ? row.lamaHutang || "-" : "-"}</dd>
                  </div> : null}
                  {isColumnVisible("alamatTerisi") ? <div>
                    <dt className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{t("supplier.table.addressFilled")}</dt>
                    <dd className={`mt-1 font-medium ${row.alamat.trim() ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
                      {t(row.alamat.trim() ? "common.true" : "common.false")}
                    </dd>
                  </div> : null}
                  {isColumnVisible("onboardingStatus") ? <div>
                    <dt className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{t("supplierOnboarding.statusLabel")}</dt>
                    <dd className="mt-1 text-sky-700 dark:text-sky-200">{t(`supplierOnboarding.status.${row.onboarding.status}`)}</dd>
                  </div> : null}
                </dl>

                <button
                  type="button"
                  onClick={() => onSelectRow?.(row)}
                  className={`mt-4 w-full rounded-lg px-3 py-2 text-sm font-medium ${
                    isSelected
                      ? "bg-sky-700 text-white dark:bg-sky-500 dark:text-slate-950"
                      : "border border-sky-200 bg-white text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-slate-800"
                  }`}
                >
                  {isSelected ? t("common.selected") : t("common.selectRow")}
                </button>
              </article>
            );
          })
        )}
      </div>

      <div className={mobileTable ? "block" : "hidden md:block"}>
        <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <ManagedTable columns={columns} rows={rows} hidden={hiddenColumns} className="w-full min-w-[900px] table-fixed text-sm">
              <colgroup>
                <col style={{ width: "120px" }} />
                <col style={{ width: "360px" }} />
                <col style={{ width: "120px" }} />
                <col style={{ width: "160px" }} />
                <col style={{ width: "150px" }} />
                <col style={{ width: "230px" }} />
              </colgroup>
              <thead className="bg-slate-100 text-left text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 font-medium">{t("common.action")}</th>
                  <th className="px-3 py-2 font-medium">
                    <SortableHeader
                      label={t("field.namaSupplier")}
                      sortValue={sortValue}
                      ascValue="nameAsc"
                      descValue="nameDesc"
                      onSortChange={onSortChange}
                    />
                  </th>
                  <th className="px-3 py-2 font-medium">{t("field.hutang")}</th>
                  <th className="px-3 py-2 font-medium">{t("field.lamaHutang")}</th>
                  <th className="px-3 py-2 font-medium">{t("supplier.table.addressFilled")}</th>
                  <th className="px-3 py-2 font-medium">{t("supplierOnboarding.statusLabel")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-slate-500 dark:text-slate-400">
                      {t("common.noData")}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, index) => {
                    const isSelected = selectedId === row.id;

                    return (
                      <tr key={row.id} className={isSelected ? "bg-sky-100 dark:bg-sky-950/40" : index % 2 ? "bg-sky-50/70 dark:bg-slate-950/40" : undefined}>
                        <td className="whitespace-nowrap px-3 py-2">
                          <button
                            type="button"
                            onClick={() => onSelectRow?.(row)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                              isSelected
                                ? "bg-sky-700 text-white dark:bg-sky-500 dark:text-slate-950"
                                : "border border-sky-200 bg-white text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-slate-800"
                            }`}
                          >
                            {isSelected ? t("common.selected") : t("common.selectRow")}
                          </button>
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100" title={row.namaSupplier || "-"}>
                          <div className={clampedCellClassName}>{row.namaSupplier || "-"}</div>
                        </td>
                        <td className="truncate px-3 py-2 text-slate-600 dark:text-slate-300">
                          {row.hutang ? t("common.true") : t("common.false")}
                        </td>
                        <td className="truncate px-3 py-2 text-slate-600 dark:text-slate-300">
                          {row.hutang ? row.lamaHutang || "-" : "-"}
                        </td>
                        <td className={`px-3 py-2 font-medium ${row.alamat.trim() ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
                          {t(row.alamat.trim() ? "common.true" : "common.false")}
                        </td>
                        <td className="px-3 py-2 text-sky-700 dark:text-sky-200">{t(`supplierOnboarding.status.${row.onboarding.status}`)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </ManagedTable>
          </div>
        </div>
      </div>

      <PaginationControls
        currentPage={pagination.page}
        totalPages={pagination.totalPages}
        totalItems={pagination.totalItems}
        pageSize={pagination.limit}
        from={rows.length === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}
        to={rows.length === 0 ? 0 : (pagination.page - 1) * pagination.limit + rows.length}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />

      <p className="text-sm text-slate-500 dark:text-slate-400">{t("common.filterResult", { count: filteredCount })}</p>
    </section>
  );
}
