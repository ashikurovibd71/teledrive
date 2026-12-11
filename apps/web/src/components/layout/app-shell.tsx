'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CloudUpload,
  FolderHeart,
  Frame,
  History,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Send,
  Settings,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useTheme, useToast } from '@/components/providers';
import { Skeleton } from '@/components/ui/skeleton';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/library', label: 'Photo Library', icon: Images },
  { href: '/albums', label: 'Albums & Faces', icon: FolderHeart },
  { href: '/frames', label: 'Frames Studio', icon: Frame },
  { href: '/uploads', label: 'Upload Center', icon: CloudUpload },
  { href: '/automation', label: 'Automation', icon: Smartphone },
  { href: '/history', label: 'Upload History', icon: History },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const authQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.me,
    retry: false,
  });

  useEffect(() => {
    if (
      authQuery.error instanceof ApiError &&
      authQuery.error.statusCode === 401
    ) {
      router.replace('/login');
    }
  }, [authQuery.error, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const handleLogout = async () => {
    try {
      await api.logout();
      queryClient.clear();
      router.replace('/login');
    } catch {
      toast({
        variant: 'error',
        title: 'Sign out failed',
      });
    }
  };

  const cycleTheme = () => {
    const next =
      theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system';
    setTheme(next);
  };

  if (authQuery.isLoading) {
    return (
      <div className="flex min-h-dvh bg-canvas">
        <aside className="hidden w-64 border-r border-line bg-muted-surface p-5 lg:block">
          <Skeleton className="h-8 w-36" />
          <div className="mt-8 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </aside>
        <div className="flex-1 p-6 lg:p-8">
          <Skeleton className="h-8 w-56" />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (authQuery.isError) {
    const isUnauthorized =
      authQuery.error instanceof ApiError &&
      authQuery.error.statusCode === 401;
    if (isUnauthorized) {
      return null;
    }
    return (
      <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6 text-center shadow-sm">
          <Activity
            aria-hidden="true"
            className="mx-auto h-10 w-10 text-amber-500"
          />
          <h1 className="mt-3 text-base font-semibold text-ink">
            TeleVault API is unavailable
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            {authQuery.error instanceof Error
              ? authQuery.error.message
              : 'Could not reach the backend server on port 4000.'}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => authQuery.refetch()}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover"
            >
              Retry Connection
            </button>
            <Link
              href="/login"
              className="rounded-lg border border-line bg-muted-surface px-4 py-2 text-xs font-medium text-ink hover:bg-subtle"
            >
              Go to Sign In
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!authQuery.data) {
    return null;
  }

  const user = authQuery.data.user;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-2.5 px-3 py-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-xs">
            <Send aria-hidden="true" className="h-4 w-4" />
          </div>
          <div>
            <span className="block text-sm font-bold tracking-tight text-ink">
              TeleVault
            </span>
            <span className="block text-[11px] text-ink-muted">
              Photo Backup Vault
            </span>
          </div>
        </div>

        <nav aria-label="Primary" className="mt-6 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-muted hover:bg-subtle hover:text-ink',
                )}
              >
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <div className="flex items-center justify-between px-3">
          <span className="text-xs font-medium text-ink-muted">Appearance</span>
          <button
            type="button"
            onClick={cycleTheme}
            title={`Theme: ${theme} (click to cycle)`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
          >
            {theme === 'light' && <Sun aria-hidden="true" className="h-3.5 w-3.5" />}
            {theme === 'dark' && <Moon aria-hidden="true" className="h-3.5 w-3.5" />}
            {theme === 'system' && (
              <Monitor aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            <span className="capitalize">{theme}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-card p-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">
              {user.name}
            </p>
            <p className="truncate text-[11px] text-ink-muted">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="rounded-lg p-2 text-ink-muted hover:bg-subtle hover:text-rose-600"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <a
        href="#main-content"
        className="visually-hidden fixed left-4 top-4 z-50 rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-muted-surface/70 p-4 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile navigation"
            className="fixed inset-y-0 left-0 z-50 w-72 border-r border-line bg-card p-4 shadow-2xl"
          >
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="rounded-lg p-2 text-ink-muted hover:bg-subtle hover:text-ink"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <div className="h-[calc(100%-3rem)]">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-expanded={mobileOpen}
                aria-label="Open navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-card text-ink hover:bg-subtle lg:hidden"
              >
                <Menu aria-hidden="true" className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1
                  id="main-content"
                  tabIndex={-1}
                  className="truncate text-lg font-semibold tracking-tight text-ink sm:text-xl"
                >
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-xs text-ink-muted">{subtitle}</p>
                )}
              </div>
            </div>
            {actions && (
              <div className="flex shrink-0 items-center gap-2">{actions}</div>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
