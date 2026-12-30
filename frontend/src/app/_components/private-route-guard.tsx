"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiLoadingState } from "./api-loading-state";
import { useAuthProvider, useResourceContext } from "ra-core";

type PrivateRouteGuardProps = {
  children: ReactNode;
};

function isPublicPath(pathname: string) {
  return pathname === "/supplier-registration" || pathname === "/login" || pathname.startsWith("/login/");
}

function isExportPath(pathname: string) {
  return (
    pathname.startsWith("/suratJalan/export/") ||
    pathname === "/invoice/export" ||
    pathname.startsWith("/invoice/export/") ||
    pathname.startsWith("/salesOrder/export") ||
    pathname.startsWith("/tagihanBelumDibayar/export")
  );
}

function getExportFallbackPath(pathname: string) {
  if (pathname.startsWith("/suratJalan/export/")) {
    return "/suratJalan";
  }

  if (pathname.startsWith("/invoice/export")) {
    return "/invoice";
  }

  if (pathname.startsWith("/salesOrder/export")) {
    return "/salesOrder";
  }

  if (pathname.startsWith("/tagihanBelumDibayar/export")) {
    return "/tagihanBelumDibayar";
  }

  return "/";
}

export function PrivateRouteGuard({ children }: PrivateRouteGuardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isChecking, setIsChecking] = useState(true);
  const isPublicRoute = useMemo(() => isPublicPath(pathname), [pathname]);
  const isExportRoute = useMemo(() => isExportPath(pathname), [pathname]);
  const auth = useAuthProvider()!;
  const resource = useResourceContext() || "";

  useEffect(() => {
    if (isPublicRoute) return;
    let mounted = true;
    async function verifySession() {
      try {
        await auth.checkAuth({});
        const allowed = await auth.canAccess!({ resource, action: isExportRoute ? "export" : "read" });
        if (!mounted) return;
        if (!allowed) {
          router.replace(isExportRoute ? getExportFallbackPath(pathname) : "/");
          return;
        }
        setIsChecking(false);
      } catch {
        if (mounted) router.replace("/login");
      }
    }

    void verifySession();
    return () => { mounted = false; };
  }, [auth, resource, isExportRoute, isPublicRoute, pathname, router]);

  if (isPublicRoute) {
    return <>{children}</>;
  }

  if (isChecking) {
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <ApiLoadingState />
      </main>
    );
  }

  return <>{children}</>;
}
