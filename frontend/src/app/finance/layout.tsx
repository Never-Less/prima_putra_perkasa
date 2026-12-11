import type { ReactNode } from "react";
import { createPageMetadata } from "../_lib/page-title";
export const metadata = createPageMetadata("/finance");
export default function FinanceLayout({ children }: { children: ReactNode }) {
  return children;
}
