"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { MemoryRouter } from "react-router-dom";
import { QueryClient } from "@tanstack/react-query";
import { CoreAdminContext, ResourceContextProvider, localStorageStore } from "ra-core";
import { adminAuth } from "../_lib/admin-auth";
import { dataProvider } from "../_lib/admin-data";

const resources: Record<string, string> = {
  customer: "customers",
  supplier: "suppliers",
  user: "users",
  salesOrder: "purchase-orders",
  salesOrderDashboard: "purchase-orders",
  invoice: "invoices",
  suratJalan: "surat-jalan",
  priceList: "price-list",
  laporanKeuangan: "laporan-keuangan",
  kasBank: "cash-ledger",
  breakGlass: "break-glass",
};

export function AdminContext({ children }: { children: ReactNode }) {
  const section = usePathname().split("/")[1] || "home";
  const [store] = useState(() => localStorageStore("1", "PPP"));
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  }));

  // Next.js owns browser history, including list filters and return URLs.
  return (
    <MemoryRouter>
      <CoreAdminContext authProvider={adminAuth} dataProvider={dataProvider} queryClient={queryClient} store={store}>
        <ResourceContextProvider value={resources[section] ?? section}>
          {children}
        </ResourceContextProvider>
      </CoreAdminContext>
    </MemoryRouter>
  );
}
