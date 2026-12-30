"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";
import { useDataProvider } from "ra-core";
import { useCurrentUserRole } from "../_hooks/use-current-user";
import { useI18n } from "../_i18n/provider";
import { defaultPaymentTerm } from "../_lib/payment-term";
import { toCustomerItem, type CustomerItem } from "../customer/_lib/customer";
import { toSupplierItem, type SupplierItem } from "../supplier/_lib/supplier";
import { ConfirmationModal } from "./confirmation-modal";

type Props =
  | { kind: "customer"; onCreated: (item: CustomerItem) => void }
  | { kind: "supplier"; onCreated: (item: SupplierItem) => void };

export function QuickParty(props: Props) {
  const { t } = useI18n();
  const provider = useDataProvider();
  const role = useCurrentUserRole();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [alias, setAlias] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (role !== "admin" && role !== "staff") return null;
  const customer = props.kind === "customer";
  const title = t(customer ? "view.quickCustomer" : "view.quickSupplier");
  const valid = name.trim() && (!customer || (address.trim() && alias.trim()));

  function close() {
    setOpen(false);
    setName("");
    setAddress("");
    setAlias("");
    setError("");
  }

  async function create() {
    if (!valid || busy) return;
    setBusy(true);
    try {
      if (props.kind === "customer") {
        const { data } = await provider.create("customers", { data: {
          nama: name.trim(), alamat: address.trim(), atasNama: alias.trim(), defaultPaymentTerm,
        } });
        const item = toCustomerItem(data);
        if (!item) throw new Error(t("view.failedSave"));
        props.onCreated(item);
      } else {
        const { data } = await provider.create("suppliers", { data: { namaSupplier: name.trim(), hutang: false } });
        const item = toSupplierItem(data);
        if (!item) throw new Error(t("view.failedSave"));
        props.onCreated(item);
      }
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("view.failedSave"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-300"
        onClick={() => setOpen(true)}><Plus size={14} />{title}</button>
      {open && createPortal(
        <ConfirmationModal isOpen title={title} description={t(customer ? "view.customerDefaults" : "view.supplierDefaults")}
          confirmLabel={t("view.add")} cancelLabel={t("view.cancel")} isLoading={busy}
          confirmDisabled={!valid} onConfirm={create} onCancel={close}>
          <fieldset disabled={busy} className="space-y-3 text-sm">
            <label className="block">{t(customer ? "view.nameCustomer" : "view.nameSupplier")} *
              <input className="erp-field mt-1 block w-full p-2" value={name} onChange={e => setName(e.target.value)} />
            </label>
            {customer && <>
              <label className="block">{t("view.address")} *
                <input className="erp-field mt-1 block w-full p-2" value={address} onChange={e => setAddress(e.target.value)} />
              </label>
              <label className="block">{t("view.alias")} *
                <input className="erp-field mt-1 block w-full p-2" value={alias} onChange={e => setAlias(e.target.value)} />
              </label>
            </>}
            {error && <p role="alert" className="text-red-600">{error}</p>}
          </fieldset>
        </ConfirmationModal>, document.body
      )}
    </>
  );
}
