"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { JudgeDemoButton } from "@/components/auth/JudgeDemoButton";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function BriefReadyLogo() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-slate-900 dark:text-white"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#6366F1] text-white shadow-xs">
        <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
      </span>
      <span className="text-base">
        Brief<span className="text-[#4F46E5] dark:text-indigo-400">Ready</span>
      </span>
    </Link>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <Button variant="ghost" size="sm" aria-label="Toggle theme">
        <Sun className="h-4 w-4" />
      </Button>
    );
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
    >
      {resolvedTheme === "dark" ? (
        <Sun className="h-4 w-4" />
      ) : (
        <Moon className="h-4 w-4" />
      )}
    </Button>
  );
}

export function AppNavbar({
  userEmail,
}: {
  userEmail?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [clientEmail, setClientEmail] = React.useState<string | null>(
    userEmail ?? null
  );

  React.useEffect(() => {
    if (userEmail !== undefined) {
      setClientEmail(userEmail);
      return;
    }
    let cancelled = false;
    fetch("/api/auth/local")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.authenticated && data?.user?.email) {
          setClientEmail(data.user.email as string);
        }
      })
      .catch(() => {
        // ignore unauthenticated check errors
      });
    return () => {
      cancelled = true;
    };
  }, [userEmail]);

  const effectiveEmail = userEmail !== undefined ? userEmail : clientEmail;

  async function handleLogout() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase?.auth.signOut();
    }
    await fetch("/api/auth/local", { method: "DELETE" });
    setClientEmail(null);
    router.push("/login");
    router.refresh();
  }

  const navLinks = effectiveEmail
    ? [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/briefs/new", label: "New Brief", icon: Plus },
        { href: "/settings", label: "Settings", icon: Settings },
      ]
    : [];

  const publicLinks = [
    { href: "/features", label: "Features" },
    { href: "/workflow", label: "Workflow" },
    { href: "/security", label: "Security" },
    { href: "/login", label: "Log in" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#06070c]/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <BriefReadyLogo />
          {effectiveEmail && (
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 md:flex"
            >
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname?.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition",
                      active
                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        {!effectiveEmail && (
          <nav
            aria-label="Public navigation"
            className="hidden items-center gap-6 md:flex"
          >
            {publicLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "text-sm font-medium transition",
                    active
                      ? "text-indigo-600 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {effectiveEmail ? (
            <>
              <span className="hidden text-xs text-slate-500 dark:text-slate-400 lg:inline">
                {effectiveEmail}
              </span>
              <Link href="/briefs/new">
                <Button size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  New Brief
                </Button>
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                aria-label="Log out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <JudgeDemoButton label="Launch Demo" size="sm" variant="pill" />
          )}
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-slate-200 bg-white px-4 py-3 space-y-1 dark:border-white/10 dark:bg-[#0c0e17] md:hidden"
        >
          {effectiveEmail ? (
            <>
              {navLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <LogOut className="h-4 w-4" />
                Log out ({effectiveEmail})
              </button>
            </>
          ) : (
            <>
              {publicLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  {item.label}
                </Link>
              ))}
              <div className="pt-2">
                <JudgeDemoButton
                  label="Launch Judge Demo"
                  size="md"
                  variant="pill"
                  className="w-full"
                />
              </div>
            </>
          )}
        </nav>
      )}
    </header>
  );
}

/**
 * Responsive Developer Shell with persistent desktop sidebar + mobile topbar drawer.
 */
export function DeveloperShell({
  userEmail,
  children,
}: {
  userEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase?.auth.signOut();
    }
    await fetch("/api/auth/local", { method: "DELETE" });
    router.push("/login");
    router.refresh();
  }

  const links = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/briefs/new", label: "New Brief", icon: Plus },
    { href: "/settings", label: "Profile & Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <div className="lg:hidden">
        <AppNavbar userEmail={userEmail} />
      </div>

      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Developer sidebar"
          className="hidden lg:flex lg:w-60 lg:flex-col lg:justify-between border-r border-slate-200/90 bg-white px-3 py-5 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="space-y-6">
            <div className="px-2 flex items-center justify-between">
              <BriefReadyLogo />
              <ThemeToggle />
            </div>

            <nav aria-label="Sidebar navigation" className="space-y-1">
              {links.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname?.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
                      active
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="px-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Signed in
              </p>
              <p className="truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                {userEmail}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-slate-600 hover:text-red-600 dark:text-slate-300 dark:hover:text-red-400"
              onClick={handleLogout}
            >
              <LogOut className="h-4 w-4" />
              Log out
            </Button>
          </div>
        </aside>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
