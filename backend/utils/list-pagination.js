function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchRegex(value) {
  const text = String(value || "").trim();

  if (!text) {
    return null;
  }

  return new RegExp(escapeRegex(text), "i");
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

function buildPaginationMeta(totalItems, page, limit) {
  const safeLimit = Math.max(1, parsePositiveInt(limit, 1));
  const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
  const currentPage = Math.min(Math.max(1, parsePositiveInt(page, 1)), totalPages);

  return {
    page: currentPage,
    limit: safeLimit,
    totalItems,
    totalPages,
  };
}

function listIdFilter(ids) {
  if (ids === undefined) return {};
  const values = typeof ids === "string" ? ids.split(",") : [];
  if (values.length > 100 || values.some(id => !/^[a-f0-9]{24}$/i.test(id))) {
    return { _id: { $in: [] } };
  }
  return { _id: { $in: values } };
}

module.exports = {
  listIdFilter,
  buildPaginationMeta,
  buildSearchRegex,
  parsePositiveInt,
};
