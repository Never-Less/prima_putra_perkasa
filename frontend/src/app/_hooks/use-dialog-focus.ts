"use client";
import { useEffect, useRef } from "react";

export function useDialogFocus<T extends HTMLElement>(isOpen: boolean, initialSelector?: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!isOpen || !dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href],button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
    )).filter((element) => element.getClientRects().length > 0);
    const initial = initialSelector ? dialog.querySelector<HTMLElement>(initialSelector)
      : dialog.querySelector<HTMLElement>('input:not([type="hidden"]):not(:disabled),textarea:not(:disabled),select:not(:disabled)');
    (initial || controls()[0])?.focus({ preventScroll: true });
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialog.contains(document.activeElement)) return;
      // A confirmation may be nested in a detail dialog; only the nearest modal traps focus.
      if ((document.activeElement as HTMLElement | null)?.closest('[aria-modal="true"]') !== dialog) return;
      const elements = controls();
      if (!elements.length) { event.preventDefault(); return; }
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      if (previous?.isConnected && (document.activeElement === document.body || dialog.contains(document.activeElement)))
        previous.focus({ preventScroll: true });
    };
  }, [isOpen, initialSelector]);
  return ref;
}
