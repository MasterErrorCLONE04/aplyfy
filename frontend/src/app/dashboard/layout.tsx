"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  Loader2,
  LogOut,
  Package,
  ShoppingBag,
  Sparkles,
  Store as StoreIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { AplyfyLogo } from "@/components/aplyfy-logo";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Inicio", icon: LayoutGrid },
  { href: "/dashboard/productos", label: "Productos", icon: Package },
  { href: "/dashboard/pedidos", label: "Pedidos", icon: ShoppingBag },
  { href: "/dashboard/tiendas", label: "Tiendas y Pagos", icon: StoreIcon },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA]">
        <Loader2 className="h-5 w-5 animate-spin text-zinc-900" />
      </div>
    );
  }

  const isStudioRoute =
    pathname.startsWith("/dashboard/crear") || pathname.startsWith("/dashboard/editor");

  if (isStudioRoute) {
    return (
      <div className="h-screen w-full overflow-hidden bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px] text-zinc-950">
        {children}
      </div>
    );
  }

  const initials = user.full_name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px] text-zinc-950">
      {/* Minimalist Architectural Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-200/80 bg-white md:sticky md:top-0 md:flex md:h-screen md:overflow-y-auto">
        <div className="flex h-15 items-center justify-between border-b border-zinc-100 px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <AplyfyLogo className="h-4 w-auto text-zinc-950" />
            <span className="text-sm font-bold tracking-tight text-zinc-950">Aplyfy</span>
          </Link>
          <span className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600">
            {user.plan}
          </span>
        </div>

        <div className="px-3 pt-5 pb-2">
          <div className="px-2.5 pb-2 font-mono text-[10px] font-medium text-zinc-400">
            Espacio de trabajo
          </div>
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard" || pathname.startsWith("/dashboard/editor")
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition ${
                    active
                      ? "bg-zinc-950 text-white shadow-2xs"
                      : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-950"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto border-t border-zinc-100 p-3">
          <div className="flex items-center gap-2.5 rounded-xl bg-zinc-50 p-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-xs font-semibold text-white">
              {initials || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-zinc-900">
                {user.full_name}
              </div>
              <div className="truncate text-[11px] text-zinc-500">{user.email}</div>
            </div>
            <button
              type="button"
              title="Cerrar sesión"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-200/70 hover:text-zinc-900"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white/95 px-3 backdrop-blur md:hidden">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2 text-sm font-bold">
            <AplyfyLogo className="h-4 w-auto text-zinc-950" />
            <span className="hidden xs:inline">Aplyfy</span>
          </Link>
          <div className="flex items-center gap-1 overflow-x-auto text-xs">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard" || pathname.startsWith("/dashboard/editor")
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 font-medium ${
                    active ? "bg-zinc-950 text-white" : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  {item.label.split(" ")[0]}
                </Link>
              );
            })}
            <button
              type="button"
              title="Cerrar sesión"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="ml-1 shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <main
          className={`flex-1 ${
            pathname === "/dashboard" ? "p-0" : "px-4 py-6 sm:px-8 sm:py-8"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
