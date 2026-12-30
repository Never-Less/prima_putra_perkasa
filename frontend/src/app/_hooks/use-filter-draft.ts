"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

type FilterChangeHandler<T extends object> = <K extends keyof T>(key: K, value: T[K]) => void;

export function useFilterDraft<T extends object>(
  filter: T,
  onFilterChange: FilterChangeHandler<T>,
  onResetFilter: () => void
) {
  const [draftFilter, setDraftFilter] = useState<T>(filter);

  const removed = useRef<keyof T | null>(null);
  useEffect(() => {
    const key = removed.current;
    removed.current = null;
    if (key !== null && filter[key] === "") {
      setDraftFilter(current => ({ ...current, [key]: "" }));
    } else {
      setDraftFilter(filter);
    }
  }, [filter]);

  const updateDraftFilter = useCallback(
    <K extends keyof T>(key: K, value: T[K]) => {
      setDraftFilter((current) => ({ ...current, [key]: value }));
    },
    []
  );

  function removeDraftFilter(key: keyof T, apply?: (next: T) => void) {
    setDraftFilter(current => ({ ...current, [key]: "" }));
    if (!filter[key]) return;
    removed.current = key;
    const next = { ...filter, [key]: "" };
    if (apply) apply(next);
    else onFilterChange(key, next[key]);
  }

  const applyDraftFilter = useCallback((event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    (Object.keys(draftFilter) as Array<keyof T>).forEach((key) => {
      onFilterChange(key, draftFilter[key]);
    });
  }, [draftFilter, onFilterChange]);

  const resetDraftFilter = useCallback(() => {
    setDraftFilter(filter);
    onResetFilter();
  }, [filter, onResetFilter]);

  return {
    draftFilter,
    updateDraftFilter,
    removeDraftFilter,
    applyDraftFilter,
    resetDraftFilter,
  };
}
