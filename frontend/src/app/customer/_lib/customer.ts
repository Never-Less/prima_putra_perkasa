import { dataProvider, fetchAdminList } from "../../_lib/admin-data";
import { decodeHtmlEntities } from "../../_lib/html-entities";
import {
  type PaginationQueryState,
  type ServerListResult,
} from "../../_lib/pagination";
import { defaultPaymentTerm, normalizePaymentTerm, type PaymentTerm } from "../../_lib/payment-term";

export type CustomerItem = {
  id: string;
  nama: string;
  alamat: string;
  npwp: string;
  atasNama: string;
  defaultPaymentTerm: PaymentTerm;
  createdAt: string;
  updatedAt: string;
};

export type CustomerFilter = {
  nama: string;
  alamat: string;
  npwp: string;
  atasNama: string;
};

export type CustomerFormState = {
  nama: string;
  alamat: string;
  npwp: string;
  atasNama: string;
  defaultPaymentTerm: PaymentTerm;
};

export type CustomerListQuery = CustomerFilter & PaginationQueryState;

export const defaultCustomerFilter: CustomerFilter = {
  nama: "",
  alamat: "",
  npwp: "",
  atasNama: "",
};

export const customerNameOptions: string[] = [];

function toText(value: unknown) {
  if (typeof value === "string") {
    return value;
  }

  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

function toDecodedText(value: unknown) {
  return decodeHtmlEntities(toText(value));
}

export function toCustomerItem(value: unknown): CustomerItem | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const row = value as Record<string, unknown>;
  const id = toText(row.id || row._id).trim();

  if (!id) {
    return null;
  }

  return {
    id,
    nama: toDecodedText(row.nama).trim(),
    alamat: toDecodedText(row.alamat).trim(),
    npwp: toDecodedText(row.npwp).trim(),
    atasNama: toDecodedText(row.atasNama).trim(),
    defaultPaymentTerm: normalizePaymentTerm(row.defaultPaymentTerm),
    createdAt: toText(row.createdAt).trim(),
    updatedAt: toText(row.updatedAt).trim(),
  };
}

function toNormalizedCustomerPayload(form: CustomerFormState) {
  return {
    nama: toDecodedText(form.nama).trim(),
    alamat: toDecodedText(form.alamat).trim(),
    npwp: toDecodedText(form.npwp).trim(),
    atasNama: toDecodedText(form.atasNama).trim(),
    defaultPaymentTerm: normalizePaymentTerm(form.defaultPaymentTerm || defaultPaymentTerm),
  };
}

export async function fetchCustomerRows() {
  const { data } = await dataProvider.getList("customers", {});
  return data.map(toCustomerItem).filter((item): item is CustomerItem => Boolean(item));
}

export async function fetchCustomerList(query: CustomerListQuery, signal?: AbortSignal): Promise<ServerListResult<CustomerItem>> {
  return fetchAdminList("customers", query, toCustomerItem, signal);
}

export async function fetchCustomersByIds(ids: string[]) {
  const { data } = await dataProvider.getMany("customers", { ids });
  return data.map(toCustomerItem).filter((item): item is CustomerItem => !!item);
}

export async function fetchCustomerById(id: string) {
  const customerId = toText(id).trim();

  if (!customerId) {
    return null;
  }

  const { data } = await dataProvider.getOne("customers", { id: customerId });
  return toCustomerItem(data);
}

export async function createCustomer(form: CustomerFormState) {
  const payload = toNormalizedCustomerPayload(form);
  const { data } = await dataProvider.create("customers", {
    data: payload,
  });
  return toCustomerItem(data);
}

export async function updateCustomer(id: string, form: CustomerFormState) {
  const payload = toNormalizedCustomerPayload(form);
  const { data } = await dataProvider.update("customers", {
    id, previousData: { id }, data: payload,
  });
  return toCustomerItem(data);
}

export async function deleteCustomer(id: string) {
  await dataProvider.delete("customers", { id });
}

function normalize(value: unknown) {
  return toText(value).trim().toLowerCase();
}

export function filterCustomerRows(rows: CustomerItem[], filter: CustomerFilter) {
  return rows.filter((row) => {
    const matchNama = normalize(row.nama).includes(normalize(filter.nama));
    const matchAlamat = normalize(row.alamat).includes(normalize(filter.alamat));
    const matchNpwp = normalize(row.npwp).includes(normalize(filter.npwp));
    const matchAtasNama = normalize(row.atasNama).includes(normalize(filter.atasNama));

    return matchNama && matchAlamat && matchNpwp && matchAtasNama;
  });
}

export function toCustomerFormState(item: CustomerItem): CustomerFormState {
  return {
    nama: item.nama,
    alamat: item.alamat,
    npwp: item.npwp,
    atasNama: item.atasNama,
    defaultPaymentTerm: normalizePaymentTerm(item.defaultPaymentTerm),
  };
}
