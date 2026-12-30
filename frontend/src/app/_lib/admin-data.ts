import type { DataProvider, GetManyParams, Identifier, RaRecord } from "ra-core";
import { requestApi, requestApiBlob } from "./api-client";
import { buildListQueryString, normalizeServerPaginationMeta, type PaginationQueryState } from "./pagination";

type Resource = {
  list: string;
  record: string;
  related?: string[];
  fresh?: boolean;
};

const resources: Record<string, Resource> = {
  customers: { list: "customers", record: "customer", related: ["purchase-orders", "price-list", "surat-jalan", "invoices"] },
  suppliers: { list: "suppliers", record: "supplier", fresh: true, related: ["pembelian", "cash-ledger"] },
  users: { list: "users", record: "user" },
  "price-list": { list: "priceList", record: "priceListItem", fresh: true },
  "purchase-orders": { list: "purchaseOrders", record: "purchaseOrder", related: ["surat-jalan", "invoices", "dashboards", "audit-logs"] },
  "surat-jalan": { list: "suratJalan", record: "suratJalan", related: ["invoices", "purchase-orders", "dashboards", "audit-logs"] },
  invoices: { list: "invoices", record: "invoice", related: ["surat-jalan", "purchase-orders", "pembelian", "laporan-keuangan", "finance", "dashboards", "audit-logs"] },
  pembelian: { list: "pembelians", record: "pembelian", related: ["laporan-keuangan", "dashboards", "finance", "audit-logs"] },
  "audit-logs": { list: "logs", record: "log", fresh: true },
};

function resourceConfig(resource: string) {
  if (!Object.hasOwn(resources, resource)) throw new Error("Unknown resource: " + resource);
  return resources[resource];
}

type Envelope = Record<string, unknown> & {
  pagination?: { totalItems?: number };
  summary?: { totalRows?: number };
};

async function readRecord<T extends RaRecord>(resource: string, id: Identifier, signal?: AbortSignal) {
  const config = resourceConfig(resource);
  const response = await requestApi<Envelope>(`/api/${resource}/${encodeURIComponent(id)}`, {
    cache: config.fresh ? "no-store" : undefined, signal,
  });
  return response[config.record] as T;
}

async function writeRecord<T extends RaRecord>(
  resource: string, method: "POST" | "PUT" | "DELETE", body?: unknown, id?: Identifier
) {
  const config = resourceConfig(resource);
  const path = `/api/${resource}` + (id == null ? "" : "/" + encodeURIComponent(id));
  const response = await requestApi<Envelope>(path, {
    method, body,
    invalidateCachePaths: [resource, ...(config.related ?? [])].map(name => "/api/" + name),
  });
  return { data: (method === "DELETE" ? { id } : response[config.record]) as T };
}

export type AdminDataProvider = DataProvider & {
  request: typeof requestApi;
  download: typeof requestApiBlob;
};

export const dataProvider: AdminDataProvider = {
  supportAbortSignal: true,
  // Reports, uploads, and workflow actions use the ERP's dedicated endpoints.
  request: requestApi,
  download: requestApiBlob,

  async getList(resource, { pagination, sort, filter, signal }) {
    const config = resourceConfig(resource);
    const query = buildListQueryString({
      ...filter,
      ...(pagination && { page: pagination.page, limit: pagination.perPage }),
      ...(sort && sort.field !== "id" && { sort: sort.field + (sort.order === "ASC" ? "Asc" : "Desc") }),
    });
    const response = await requestApi<Envelope>(`/api/${resource}${query}`, {
      signal, cache: config.fresh ? "no-store" : undefined,
    });
    const rows = response[config.list];
    const data = Array.isArray(rows) ? rows : [];
    const total = Number(response.summary?.totalRows ?? response.pagination?.totalItems ?? data.length);
    return { data, total, meta: { pagination: response.pagination } };
  },

  async getOne(resource, { id, signal }) {
    return { data: await readRecord(resource, id, signal) };
  },
  async getMany<T extends RaRecord>(resource: string, { ids, signal }: GetManyParams<T>) {
    const unique = [...new Set(ids.map(String))];
    const records = new Map<string, T>();
    for (let start = 0; start < unique.length; start += 100) {
      const batch = unique.slice(start, start + 100);
      const { data } = await dataProvider.getList<T>(resource, {
        filter: { ids: batch.join(",") }, pagination: { page: 1, perPage: batch.length }, signal,
      });
      for (const record of data) records.set(String(record.id), record);
    }
    return { data: ids.map(id => records.get(String(id))).filter((row): row is T => !!row) };
  },
  getManyReference(resource, { target, id, filter, ...params }) {
    return dataProvider.getList(resource, { ...params, filter: { ...filter, [target]: id } });
  },
  create: (resource, { data }) => writeRecord(resource, "POST", data),
  update: (resource, { id, data }) => writeRecord(resource, "PUT", data, id),
  delete: (resource, { id }) => writeRecord(resource, "DELETE", undefined, id),

  // The API has no atomic batch mutation endpoint.
  async updateMany() { throw new Error("Bulk updates are unavailable"); },
  async deleteMany() { throw new Error("Bulk deletion is unavailable"); },
};

export async function fetchAdminList<T>(
  resource: string, query: PaginationQueryState, convert: (value: unknown) => T | null, signal?: AbortSignal
) {
  const { page, limit, ...filter } = query;
  const { data, total, meta } = await dataProvider.getList(resource, {
    signal, filter, pagination: { page, perPage: limit },
  });
  const items = data.map(convert).filter((item): item is T => item !== null);
  const pagination = normalizeServerPaginationMeta(meta.pagination, { page, limit });
  return { items, pagination, totalRows: total ?? pagination.totalItems };
}
