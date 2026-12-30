"use client";

import { useEffect, useRef } from "react";
import { useViewPreference } from "./use-view-preference";
import { useRouter } from "next/navigation";
import {
  buildListRouteWithPagination,
  normalizePaginationQueryState,
  normalizeStringFilterQueryState,
  type PaginationQueryState,
} from "../_lib/pagination";

type PersistentListUrlOptions<TFilter extends Record<string, string>> = {
  enabled: boolean;
  basePath: string;
  defaultFilter: TFilter;
  readFilter?: (params: URLSearchParams) => TFilter;
  defaultPagination: PaginationQueryState;
  defaultSort: string;
  filter: TFilter;
  pagination: PaginationQueryState;
  sort: string;
  setFilter: (value: TFilter) => void;
  setPagination: (value: PaginationQueryState) => void;
  setSort: (value: string) => void;
};

export function usePersistentListUrl<TFilter extends Record<string, string>>({
  enabled,
  basePath,
  defaultFilter,
  readFilter,
  defaultPagination,
  defaultSort,
  filter,
  pagination,
  sort,
  setFilter,
  setPagination,
  setSort,
}: PersistentListUrlOptions<TFilter>) {
  const router = useRouter();
  const applyingBrowserHistory = useRef(false);
  const [preferredLimit] = useViewPreference("limit", defaultPagination.limit);
  const initial = useRef(true);

  useEffect(() => {
    if (!enabled) return;
    const applyLocation = () => {
      const params = new URLSearchParams(window.location.search);
      applyingBrowserHistory.current = true;
      setFilter(readFilter ? readFilter(params) : normalizeStringFilterQueryState(params, defaultFilter));
      setPagination(normalizePaginationQueryState({ page: params.get("page"), limit: params.get("limit") }, defaultPagination));
      setSort(String(params.get("sort") || defaultSort));
    };
    window.addEventListener("popstate", applyLocation);
    return () => window.removeEventListener("popstate", applyLocation);
  }, [readFilter, defaultFilter, defaultPagination, defaultSort, enabled, setFilter, setPagination, setSort]);

  useEffect(() => {
    if (!enabled) return;
    if (applyingBrowserHistory.current) {
      applyingBrowserHistory.current = false;
      return;
    }
    if (initial.current) {
      initial.current = false;
      if (!new URLSearchParams(window.location.search).has("limit") &&
          [5, 10, 20, 50].includes(preferredLimit) && preferredLimit !== pagination.limit) {
        setPagination({ ...pagination, page: 1, limit: preferredLimit });
        return;
      }
    }
    const target = buildListRouteWithPagination(basePath, pagination, { ...filter, sort });
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== target) router.replace(target, { scroll: false });
  }, [basePath, enabled, filter, pagination, preferredLimit, router, setPagination, sort]);
}
