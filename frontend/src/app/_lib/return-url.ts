// Only accept an internal path belonging to the caller's explicitly allowed page.
export function safePageReturn(
  value: string | null | undefined,
  allowedPath: string,
  fallback = "",
) {
  if (!value || value.length > 12000 || !value.startsWith("/")) return fallback;
  try {
    const url = new URL(value, "https://erp.local");
    if (url.origin !== "https://erp.local" || url.pathname !== allowedPath)
      return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}
