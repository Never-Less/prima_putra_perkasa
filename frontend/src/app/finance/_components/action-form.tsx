"use client";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Select from "react-select";
import { AppDateInput } from "../../_components/app-date-input";
import { useI18n } from "../../_i18n/provider";
import { dataProvider } from "../../_lib/admin-data";
import { useFinanceConfirmation } from "./finance-confirmation";
import { requestUnsavedChangesConfirmation, useUnsavedChangesWarning } from "../../_hooks/use-unsaved-changes-warning";
import {
  accountTypes,
  decimal,
  jakartaToday,
  money,
  units,
  type Account,
  type OpenItem,
  type Payment,
  type Journal,
  type Statement,
} from "../_lib/finance";

type Props = {
  mode: string;
  kind: string;
  accounts: Account[];
  items: OpenItem[];
  payments: Payment[];
  busy: boolean;
  initialJournal?: Journal;
  initialAccount?: Account;
  onSave: (path: string, body: unknown, method?: string) => Promise<boolean>;
  onCancel?: () => void;
};
export function ActionForm({
  mode,
  kind,
  accounts,
  items,
  payments,
  busy,
  onSave,
  initialJournal,
  initialAccount,
  onCancel,
}: Props) {
  const { t, locale } = useI18n();
  const confirm = useFinanceConfirmation();
  const [values, setValues] = useState<Record<string, string>>({
    postingDate: jakartaToday(),
    documentDate: jakartaToday(),
    allocationDate: jakartaToday(),
    accountType: "expense",
    openingBalance: "0",
    openingDate: jakartaToday(),
    rate: "0",
    baseNumerator: "1",
    baseDenominator: "1",
    rounding: "halfUp",
    effectiveFrom: jakartaToday(),
    effectiveTo: "2099-12-31",
    taxAmount: "0",
    opening: "0",
    closing: "0",
    month: jakartaToday().slice(0, 7),
    isLocked: "true",
    financeRole: "viewer",
    cashFlowCategory: "unclassified",
    mode: "manual",
    frequency: "monthly",
    interval: "1",
    ...(initialAccount ? {
      code: initialAccount.code,
      name: initialAccount.name,
      description: initialAccount.description || "",
      parentId: initialAccount.parentId || "",
      isPlaceholder: String(initialAccount.isPlaceholder),
      isHidden: String(Boolean(initialAccount.isHidden)),
    } : {}),
    ...(initialJournal
      ? {
          postingDate: initialJournal.postingDate,
          documentDate: initialJournal.documentDate,
          reference: initialJournal.reference,
          description: initialJournal.description,
          cashFlowCategory: initialJournal.cashFlowCategory || "unclassified",
          taxInvoiceReference: initialJournal.taxInvoiceReference || "",
          ...(mode === "source" ? { sourceId: initialJournal.sourceId || "", controlAccountId: initialJournal.lines[0]?.accountId || "", counterAccountId: initialJournal.lines[1]?.accountId || "", taxAccountId: initialJournal.lines[2]?.accountId || "", taxAmount: initialJournal.sourceType === "bill" ? initialJournal.lines[2]?.debit || "0" : "0" } : {}),
        }
      : {}),
  });
  const [lines, setLines] = useState(
    initialJournal?.lines.map((l) => ({
      accountId: l.accountId,
      debit: l.debit,
      credit: l.credit,
      memo: l.memo || "",
    })) || [
      { accountId: "", debit: "", credit: "", memo: "" },
      { accountId: "", debit: "", credit: "", memo: "" },
    ],
  );
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [options, setOptions] = useState<{ id: string; label: string }[]>([]);
  const [optionError, setOptionError] = useState(false);
  const [preview, setPreview] = useState<{ input: string; duplicateCount: number; difference: string; lines: { date: string; reference: string; description: string; amount: string }[] } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false), [previewError, setPreviewError] = useState(false);
  const importInput = JSON.stringify([values.accountId, values.from, values.to, values.opening, values.closing, values.csv]);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const baseline = useRef(JSON.stringify({ values, lines, allocations }));
  useUnsavedChangesWarning(!busy && JSON.stringify({ values, lines, allocations }) !== baseline.current, t("common.unsavedChangesWarning"));
  useEffect(() => {
    if (mode !== "statement" || !values.accountId || !values.from) return;
    let active = true;
    dataProvider.request<{ statements: Statement[] }>("/api/finance/statements", { cache: "no-store" }).then(({ statements }) => {
      if (!active) return;
      const previous = statements.filter((row) => row.accountId === values.accountId && row.state === "reconciled" && row.to < values.from).sort((a, b) => b.to.localeCompare(a.to))[0];
      setValues((all) => ({ ...all, opening: previous ? decimal(BigInt(previous.closingMinor)) : "0" }));
    }).catch(() => { if (active) setOptionError(true); });
    return () => { active = false; };
  }, [mode, values.accountId, values.from, values.mode]);
  useEffect(() => {
    if (!["source", "payment", "schedule", "access"].includes(mode)) return;
    let active = true;
    dataProvider.request<Record<string, { id: string; label: string }[]>>(
      `/api/finance/${mode === "schedule" ? "template-options" : mode === "access" ? "user-options" : mode === "source" ? "source-options" : "party-options"}?kind=${kind}`,
      { cache: "no-store" },
    )
      .then((data) => {
        if (active)
          setOptions(
            data.sources || data.parties || data.templates || data.users || [],
          );
      })
      .catch(() => {
        if (active) setOptionError(true);
      });
    return () => {
      active = false;
    };
  }, [kind, mode]);
  const set = (key: string, value: string) =>
    setValues((v) => ({ ...v, [key]: value }));
  const label = (key: string, child: ReactNode) => (
    <label className="grid gap-1 text-sm" key={key}>
      <span>{t(`finance.${key}`)}</span>
      {child}
    </label>
  );
  const input = (key: string, required = true) =>
    label(
      key,
      <input
        className="erp-field w-full"
        value={values[key] || ""}
        required={required}
        onChange={(e) => set(key, e.target.value)}
      />,
    );
  const at = (key: string) =>
    label(
      key,
      <AppDateInput
        className="erp-field w-full"
        value={values[key] || ""}
        required
        onValueChange={(v) => set(key, v)}
      />,
    );
  const pick = (
    key: string,
    rows: { value: string; label: string }[],
    required = true,
  ) =>
    label(
      key,
      <Select
        inputId={`finance-${key}`}
        aria-label={t(`finance.${key}`)}
        className="text-slate-900"
        classNamePrefix="finance-select"
        options={rows}
        value={rows.find((a) => a.value === values[key]) || null}
        onChange={(a) => set(key, a?.value || "")}
        placeholder={t("finance.choose")}
        noOptionsMessage={() => t("finance.empty")}
        isClearable
        isSearchable
        required={required}
      />,
    );
  const account = (key: string, types?: string[], placeholders = false) =>
    pick(
      key,
      accounts
        .filter(
          (a) =>
            a.isActive && a._id !== initialAccount?._id &&
            (placeholders ? a.isPlaceholder : !a.isPlaceholder) &&
            (!types || types.includes(a.accountType)),
        )
        .map((a) => ({ value: a._id, label: `${a.code} · ${a.name}` })),
      !["parentId", "taxAccountId", "openingEquityAccountId", "refundBankAccountId"].includes(key),
    );
  const selectedPayment = payments.find((p) => p._id === values.paymentId);
  const eligible = items.filter(
    (i) =>
      i.kind === kind &&
      units(i.outstanding) > BigInt(0) &&
      (mode === "allocation"
        ? i.partyId === selectedPayment?.partyId &&
          i.controlAccountId === selectedPayment?.controlAccountId
        : i.partyId === values.partyId &&
          i.controlAccountId === values.controlAccountId),
  );
  let debit = BigInt(0),
    credit = BigInt(0),
    validTotals = true;
  try {
    for (const l of lines) {
      debit += units(l.debit || "0");
      credit += units(l.credit || "0");
    }
  } catch {
    validTotals = false;
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = { ...values, idempotencyKey, kind };
    const allocated = Object.entries(allocations)
      .filter(([id, amount]) => amount && eligible.some((i) => i._id === id))
      .map(([openItemId, amount]) => ({ openItemId, amount }));
    if (mode === "journal")
      await onSave(
        initialJournal ? `/transactions/${initialJournal._id}` : "/transactions",
        {
          ...body,
          ...(initialJournal ? { revision: initialJournal.revision || 0 } : {}),
          lines: lines.map((l) => ({
            ...l,
            debit: l.debit || "0",
            credit: l.credit || "0",
          })),
        },
        initialJournal ? "PUT" : "POST",
      );
    if (mode === "account")
      await onSave("/accounts", {
        ...body,
        parentId: values.parentId || null,
        isPlaceholder: values.isPlaceholder === "true",
      });
    if (mode === "editAccount" && initialAccount)
      await onSave(`/accounts/${initialAccount._id}`, {
        code: values.code,
        name: values.name,
        description: values.description,
        parentId: values.parentId || null,
        isPlaceholder: values.isPlaceholder === "true",
        isHidden: values.isHidden === "true",
      }, "PATCH");
    if (mode === "source" && await confirm(t("finance.confirmPost")))
      await onSave(`/sources/${kind}/${values.sourceId}/post`, { ...body, repost: Boolean(initialJournal) });
    if (mode === "payment" && await confirm(t("finance.confirmPayment")))
      await onSave("/payments", { ...body, allocations: allocated });
    if (mode === "allocation" && await confirm(t("finance.confirmPayment")))
      await onSave(`/payments/${values.paymentId}/allocations`, {
        ...body,
        allocations: allocated,
      });
    if (mode === "transfer" && await confirm(t("finance.confirmPost")))
      await onSave("/transfers", body);
    if (mode === "period" && await confirm(t("finance.confirmPeriod")))
      await onSave(
        `/periods/${values.month}`,
        { ...body, isLocked: values.isLocked === "true" },
        "PUT",
      );
    if (mode === "access")
      await onSave(`/access/${values.userId}`, body, "PUT");
    if (mode === "tax")
      await onSave("/taxes", {
        ...body,
        inclusive: values.inclusive === "true",
      });
    if (mode === "statement") await onSave("/statements", body);
    if (mode === "budget") await onSave("/budgets", body, "PUT");
    if (mode === "schedule") await onSave("/schedules", body);
    if (mode === "credit" && await confirm(t("finance.confirmPost")))
      await onSave("/credit-notes", body);
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      {!["account", "editAccount", "access", "period"].includes(mode) && <details className="finance-table-help">
        <summary>{t("finance.formHelp")}</summary><p>{t("finance.moneyHint")}</p>
      </details>}
      {optionError && (
        <p role="alert" className="text-red-600">
          {t("finance.error.server.failed")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {mode === "editAccount" && <>
          {input("code")}
          {input("name")}
          {input("description", false)}
          {label("isHidden", <input type="checkbox" checked={values.isHidden === "true"} onChange={event=>set("isHidden",String(event.target.checked))} />)}
          {account("parentId", undefined, true)}
          {label("isPlaceholder", <input type="checkbox" checked={values.isPlaceholder === "true"} onChange={event=>set("isPlaceholder",String(event.target.checked))} />)}
        </>}
        {["journal", "source", "payment", "transfer", "credit"].includes(
          mode,
        ) && at("postingDate")}
        {["journal", "payment", "transfer", "statement", "credit"].includes(
          mode,
        ) && input("reference", mode !== "journal")}
        {["journal", "payment", "transfer", "credit"].includes(mode) &&
          input("description", mode !== "journal")}
        {["journal", "payment", "transfer"].includes(mode) &&
          pick(
            "cashFlowCategory",
            ["operating", "investing", "financing", "unclassified"].map(
              (k) => ({ value: k, label: t(`finance.${k}`) }),
            ),
          )}
        {mode === "journal" && at("documentDate")}
        {mode === "account" && (
          <>
            {input("code")}
            {input("name")}
            {pick(
              "accountType",
              accountTypes.map((a) => ({
                value: a,
                label: t(`finance.type.${a}`),
              })),
            )}
            {account("parentId", undefined, true)}
            {input("openingBalance", false)}
            {at("openingDate")}
            {account("openingEquityAccountId", ["equity"])}
            {input("description", false)}
            {label(
              "isPlaceholder",
              <input
                type="checkbox"
                checked={values.isPlaceholder === "true"}
                onChange={(e) => set("isPlaceholder", String(e.target.checked))}
              />,
            )}
          </>
        )}
        {mode === "source" && (
          <>
            {input("taxInvoiceReference", false)}
            {pick(
              "sourceId",
              options.map((o) => ({ value: o.id, label: o.label })),
            )}
            {account("controlAccountId", [kind])}
            {account(
              "counterAccountId",
              kind === "receivable" ? ["income"] : ["asset", "expense"],
            )}
            {account(
              "taxAccountId",
              kind === "receivable" ? ["liability"] : ["asset"],
            )}
            {kind === "payable" && input("taxAmount")}
          </>
        )}
        {mode === "payment" && (
          <>
            {pick(
              "partyId",
              options.map((o) => ({ value: o.id, label: o.label })),
            )}
            {account("controlAccountId", [kind])}
            {account("bankAccountId", ["bank", "cash"])}
            {input("amount")}
          </>
        )}
        {mode === "allocation" && (
          <>
            {pick(
              "paymentId",
              payments
                .filter(
                  (p) => p.kind === kind && units(p.unapplied) > BigInt(0),
                )
                .map((p) => ({
                  value: p._id,
                  label: `${p.reference} · ${p.partyName} · ${p.unapplied}`,
                })),
            )}
            {at("allocationDate")}
          </>
        )}
        {mode === "transfer" && (
          <>
            {account("fromAccountId", ["bank", "cash"])}
            {account("toAccountId", ["bank", "cash"])}
            {input("amount")}
          </>
        )}
        {mode === "credit" && (
          <>
            {pick(
              "openItemId",
              items
                .filter(
                  (i) => i.kind === kind,
                )
                .map((i) => ({
                  value: i._id,
                  label: `${i.reference} · ${i.partyName} · ${i.outstanding}`,
                })),
            )}
            {input("amount")}
            {input("taxAmount")}
            {account("refundBankAccountId", ["bank", "cash"])}
            <p className="text-sm sm:col-span-2">{t("finance.creditRefundHint")}</p>
          </>
        )}
        {mode === "period" && (
          <>
            {label(
              "month",
              <AppDateInput
                mode="month"
                className="erp-field w-full"
                value={values.month}
                onValueChange={(v) => set("month", v)}
                required
              />,
            )}
            {pick("isLocked", [
              { value: "true", label: t("finance.lock") },
              { value: "false", label: t("finance.unlock") },
            ])}
            {input("reason")}
          </>
        )}
        {mode === "access" && (
          <>
            {pick(
              "userId",
              options.map((o) => ({ value: o.id, label: o.label })),
            )}
            {pick(
              "financeRole",
              ["staff", "viewer"].map((r) => ({
                value: r,
                label: t(`finance.${r}`),
              })),
            )}
          </>
        )}
        {mode === "budget" && (
          <>
            {pick(
              "periodType",
              ["monthly", "annual"].map((r) => ({
                value: r,
                label: t(`finance.${r}`),
              })),
            )}
            {values.periodType === "annual"
              ? input("year")
              : label(
                  "month",
                  <AppDateInput
                    mode="month"
                    className="erp-field w-full"
                    value={values.month}
                    onValueChange={(v) => set("month", v)}
                    required
                  />,
                )}
            {account("accountId", ["income", "expense"])}
            {input("amount")}
          </>
        )}
        {mode === "schedule" && (
          <>
            {input("name")}
            {pick("frequency", ["daily", "weekly", "monthly", "yearly"].map((value) => ({ value, label: t("finance.frequency." + value) })))}
            {input("interval")}
            {pick(
              "templateJournalId",
              options.map((o) => ({ value: o.id, label: o.label })),
            )}
            {at("startDate")}
            {at("endDate")}
            <p className="text-sm sm:col-span-2">{t("finance.scheduleHint")}</p>
          </>
        )}
        {mode === "tax" && (
          <>
            {input("name")}
            {input("rate")}
            {input("baseNumerator")}
            {input("baseDenominator")}
            {pick(
              "rounding",
              ["halfUp", "down", "up"].map((r) => ({
                value: r,
                label: t(`finance.${r}`),
              })),
            )}
            {label(
              "inclusive",
              <input
                type="checkbox"
                checked={values.inclusive === "true"}
                onChange={(e) => set("inclusive", String(e.target.checked))}
              />,
            )}
            {at("effectiveFrom")}
            {at("effectiveTo")}
            {account("accountId", ["asset", "liability"])}
          </>
        )}
        {mode === "statement" && (
          <>
            {pick("mode", [{ value: "manual", label: t("finance.manualReconcile") }, { value: "imported", label: t("finance.importStatement") }])}
            {account("accountId", ["bank", "cash"])}
            {at("from")}
            {at("to")}
            {label("opening", <input className="erp-field" required value={values.opening} readOnly />)}
            {input("closing")}
            <p className="text-sm text-slate-500 sm:col-span-2">{t("finance.statementOpeningHint")}</p>
            {values.mode !== "manual" && label(
              "csv",
              <textarea
                className="erp-field min-h-40 w-full font-mono"
                value={values.csv || ""}
                onChange={(e) => set("csv", e.target.value)}
                required
              />,
            )}
            <p className="text-sm sm:col-span-2">{t(values.mode === "manual" ? "finance.manualReconcileHint" : "finance.csvHint")}</p>
            {values.mode === "imported" && <div className="space-y-3 sm:col-span-2">
              <button type="button" className="erp-button" disabled={busy || previewBusy || !values.accountId || !values.csv || !values.from || !values.to} onClick={async () => {
                setPreviewBusy(true); setPreviewError(false);
                try { const result = await dataProvider.request<Omit<NonNullable<typeof preview>, "input">>("/api/finance/statements/preview", { method: "POST", body: values }); setPreview({ ...result, input: importInput }); }
                catch { setPreviewError(true); setPreview(null); }
                finally { setPreviewBusy(false); }
              }}>{t("finance.previewImport")}</button>
              {previewError && <p role="alert" className="text-red-600">{t("finance.previewImportError")}</p>}
              {preview && preview.input === importInput && <>
                <p>{t("finance.importPreviewSummary", { count: String(preview.lines.length), duplicates: String(preview.duplicateCount) })} · {t("finance.difference")}: {money(preview.difference, locale)}</p>
                <div className="max-h-64 overflow-auto"><table className="w-full"><thead><tr>{["postingDate", "reference", "description", "amount"].map((key) => <th key={key} className="text-left">{t("finance." + key)}</th>)}</tr></thead><tbody>{preview.lines.map((line, index) => <tr key={index}><td>{line.date}</td><td>{line.reference}</td><td>{line.description}</td><td>{money(line.amount, locale)}</td></tr>)}</tbody></table></div>
              </>}
            </div>}
          </>
        )}
      </div>
      {mode === "journal" && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {["accountId", "debit", "credit", "memo", "actions"].map(
                  (k) => (
                    <th className="p-2 text-left" key={k}>
                      {t(`finance.${k}`)}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {lines.map((l, index) => (
                <tr key={index}>
                  <td className="min-w-52 p-1">
                    <select
                      aria-label={t("finance.accountId")}
                      className="erp-field w-full"
                      required
                      value={l.accountId}
                      onChange={(e) =>
                        setLines((all) =>
                          all.map((row, i) =>
                            i === index
                              ? { ...row, accountId: e.target.value }
                              : row,
                          ),
                        )
                      }
                    >
                      <option value="">{t("finance.choose")}</option>
                      {accounts
                        .filter(
                          (a) =>
                            a.isActive &&
                            !a.isPlaceholder &&
                            !["receivable", "payable"].includes(a.accountType),
                        )
                        .map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.code} · {a.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  {(["debit", "credit", "memo"] as const).map((key) => (
                    <td className="p-1" key={key}>
                      <input
                        aria-label={t(`finance.${key}`)}
                        className="erp-field w-full min-w-24"
                        inputMode={key === "memo" ? "text" : "decimal"}
                        value={l[key]}
                        onChange={(e) =>
                          setLines((all) =>
                            all.map((row, i) =>
                              i === index
                                ? { ...row, [key]: e.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                    </td>
                  ))}
                  <td>
                    <button
                      type="button"
                      disabled={lines.length <= 2}
                      onClick={() =>
                        setLines((all) => all.filter((_, i) => i !== index))
                      }
                    >
                      {t("finance.remove")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex justify-between gap-3">
            <button
              type="button"
              className="erp-button"
              disabled={lines.length >= 200}
              onClick={() =>
                setLines((all) => [
                  ...all,
                  { accountId: "", debit: "", credit: "", memo: "" },
                ])
              }
            >
              {t("finance.addLine")}
            </button>
            <p aria-live="polite">
              {t("finance.debit")}: {money(decimal(debit), locale)} · {t("finance.credit")}:{" "}
              {money(decimal(credit), locale)} · {t("finance.difference")}:{" "}
              {money(decimal(debit - credit), locale)}
            </p>
          </div>
        </div>
      )}
      {["payment", "allocation"].includes(mode) && (
        <section>
          <h3 className="mb-2 font-medium">{t("finance.allocations")}</h3>
          <p className="mb-3 text-sm text-slate-500">
            {t("finance.advanceHint")}
          </p>
          {eligible.map((item) => (
            <label
              key={item._id}
              className="mb-2 flex items-center justify-between gap-3 text-sm"
            >
              <span>
                {item.reference} · {t("finance.outstanding")}:{" "}
                {item.outstanding}
              </span>
              <input
                aria-label={`${t("finance.amount")} ${item.reference}`}
                className="erp-field w-40"
                inputMode="decimal"
                value={allocations[item._id] || ""}
                onChange={(e) =>
                  setAllocations((all) => ({
                    ...all,
                    [item._id]: e.target.value,
                  }))
                }
              />
            </label>
          ))}
        </section>
      )}
      <div className="finance-form-footer">
      {onCancel && <button type="button" className="erp-button" disabled={busy} onClick={async () => {
        if (await requestUnsavedChangesConfirmation(t("common.unsavedChangesWarning"))) onCancel();
      }}>{t("finance.cancelAction")}</button>}
      <button
        type="submit"
        className="erp-button-primary"
        disabled={
          busy ||
          optionError ||
          (mode === "statement" && values.mode === "imported" && (!preview || preview.input !== importInput || preview.duplicateCount > 0 || preview.difference !== "0.00")) ||
          (mode === "journal" &&
            (!validTotals || debit !== credit || debit <= BigInt(0)))
        }
      >
        {t(
          busy
            ? "finance.saving"
            : mode === "journal"
              ? "finance.recordTransaction"
              : "finance.save",
        )}
      </button>
      </div>
    </form>
  );
}
