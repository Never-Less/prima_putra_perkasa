"use client";

import { useEffect } from "react";

export type LoadOptions = { showLoading?: boolean; signal?: AbortSignal };

// Keep the previous page visible when the tab regains focus. Never refresh an edit form.
export function useLiveLoad(load: (options?: LoadOptions) => Promise<unknown>, refresh = true) {
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let updated = Date.now();
    let pending = true;
    // Skip React Strict Mode's discarded mount before issuing a request.
    queueMicrotask(() => {
      if (!signal.aborted) void load({ signal }).finally(() => { pending = false; });
    });

    const revalidate = () => {
      if (!refresh || pending || document.hidden || document.querySelector('[role="dialog"]') || Date.now() - updated < 60_000) return;
      pending = true;
      updated = Date.now();
      void load({ signal, showLoading: false }).finally(() => { pending = false; });
    };
    window.addEventListener("focus", revalidate);
    window.addEventListener("online", revalidate);
    return () => {
      controller.abort();
      window.removeEventListener("focus", revalidate);
      window.removeEventListener("online", revalidate);
    };
  }, [load, refresh]);
}
