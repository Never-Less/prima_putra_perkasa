import { dataProvider, fetchAdminList } from "../../_lib/admin-data";
import {
  type PaginationQueryState,
  type ServerListResult,
} from "../../_lib/pagination";

export type UserRole = "admin" | "staff";

export type UserItem = {
  id: string;
  username: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
};

export type UserFilter = {
  username: string;
  role: "" | UserRole;
};

export type UserFormState = {
  username: string;
  password: string;
  role: UserRole;
};

export type UserListQuery = UserFilter & PaginationQueryState;

export const userRoleOptions: UserRole[] = ["admin", "staff"];

export const defaultUserFilter: UserFilter = {
  username: "",
  role: "",
};

function toText(value: unknown) {
  if (typeof value === "string") {
    return value;
  }

  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

function normalizeRole(value: unknown): UserRole {
  const normalized = toText(value).trim().toLowerCase();

  return normalized === "admin" ? "admin" : "staff";
}

function toUserItem(value: unknown): UserItem | null {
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
    username: toText(row.username).trim(),
    role: normalizeRole(row.role),
    createdAt: toText(row.createdAt).trim(),
    updatedAt: toText(row.updatedAt).trim(),
  };
}

function toNormalizedUserPayload(form: UserFormState) {
  const password = toText(form.password);

  return {
    username: toText(form.username).trim(),
    password: password.trim() ? password : undefined,
    role: normalizeRole(form.role),
  };
}

export async function fetchUserList(query: UserListQuery, signal?: AbortSignal): Promise<ServerListResult<UserItem>> {
  return fetchAdminList("users", query, toUserItem, signal);
}

export async function fetchUserById(id: string) {
  const userId = toText(id).trim();

  if (!userId) {
    return null;
  }

  const { data } = await dataProvider.getOne("users", { id: userId });
  return toUserItem(data);
}

export async function createUser(form: UserFormState) {
  const { data } = await dataProvider.create("users", {
    data: toNormalizedUserPayload(form),
  });
  return toUserItem(data);
}

export async function updateUser(id: string, form: UserFormState) {
  const { data } = await dataProvider.update("users", {
    id, previousData: { id }, data: toNormalizedUserPayload(form),
  });
  return toUserItem(data);
}

export async function deleteUser(id: string) {
  await dataProvider.delete("users", { id });
}

export function toUserFormState(item: UserItem): UserFormState {
  return {
    username: item.username,
    password: "",
    role: item.role,
  };
}
