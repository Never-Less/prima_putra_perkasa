"use client";

import { useStore } from "ra-core";
import { usePathname } from "next/navigation";
import { useCurrentUserId } from "./use-current-user";

export function useViewPreference<T>(name: string, fallback: T) {
  const user = useCurrentUserId();
  const path = usePathname();
  return useStore<T>(`views.${user}.${path}.${name}`, fallback);
}
