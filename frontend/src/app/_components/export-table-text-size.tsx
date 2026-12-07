"use client";

import { useState } from "react";
import { useI18n } from "../_i18n/provider";

const sizes = ["small", "standard", "large"] as const;
export type ExportTableTextSize = (typeof sizes)[number];

export function useExportTableTextSize() {
  const { t } = useI18n();
  const [textSize, setTextSize] = useState<ExportTableTextSize>("standard");
  const textSizeControl = (
    <label className="flex items-center gap-2 text-sm print:hidden">
      <span>{t("export.tableTextSize.label")}</span>
      <select
        className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-slate-900"
        value={textSize}
        onChange={(event) => setTextSize(event.target.value as ExportTableTextSize)}
      >
        {sizes.map((size) => (
          <option key={size} value={size}>{t(`export.tableTextSize.${size}`)}</option>
        ))}
      </select>
    </label>
  );

  return { textSize, textSizeControl };
}
