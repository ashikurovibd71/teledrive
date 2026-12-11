'use client';

import { useQuery } from '@tanstack/react-query';
import { formatBytes } from '@televault/shared';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudUpload,
  FileImage,
  HardDrive,
  RefreshCw,
  Send,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import Link from 'next/link';
import React from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatRelativeTime, formatSourceLabel } from '@/lib/utils';

export default function DashboardPage() {
  const authQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.me,
    retry: false,
  });

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.getDashboard,
    enabled: Boolean(authQuery.data),
    refetchInterval: 15_000,
  });

  return (
    <AppShell
      title="Dashboard"
      subtitle="Overview of your Telegram photo vault, upload queue, and Android automation"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Link
            href="/uploads"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-medium text-white hover:bg-brand-hover"
          >
            <CloudUpload aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Upload Photos</span>
          </Link>
        </div>
      }
    >
      {isLoading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <Skeleton className="h-72 lg:col-span-2" />
            <Skeleton className="h-72" />
          </div>
        </div>
      ) : isError || !data ? (
        <EmptyState
          icon={AlertTriangle}
          title="Unable to load dashboard metrics"
          description={
            error instanceof Error ? error.message : 'Please try again.'
          }
          action={<Button onClick={() => refetch()}>Retry</Button>}
        />
      ) : (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <section aria-label="Backup metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              label="Total Backed-up Files"
              value={data.summary.totalFiles.toLocaleString()}
              hint={`${data.summary.duplicatesSkipped} duplicates skipped`}
              icon={FileImage}
              tone="brand"
            />
            <KpiCard
              label="Total Backup Size"
              value={formatBytes(data.summary.totalSizeBytes)}
              hint="Delivered to Telegram"
              icon={HardDrive}
              tone="neutral"
            />
            <KpiCard
              label="Successful Uploads"
              value={data.summary.successfulUploads.toLocaleString()}
              hint="Confirmed by Telegram"
              icon={CheckCircle2}
              tone="success"
            />
            <KpiCard
              label="Pending Uploads"
              value={data.summary.pendingUploads.toLocaleString()}
              hint="Queued / processing"
              icon={Clock}
              tone="warning"
            />
            <KpiCard
              label="Failed Uploads"
              value={data.summary.failedUploads.toLocaleString()}
              hint={
                data.summary.failedUploads > 0
                  ? 'Review in Upload History'
                  : 'No active failures'
              }
              icon={AlertTriangle}
              tone={data.summary.failedUploads > 0 ? 'danger' : 'neutral'}
            />
          </section>

          {/* Chart + Status Panels */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Upload Activity Chart */}
            <Card className="lg:col-span-2">
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Upload Activity (Last 14 Days)</CardTitle>
                  <CardDescription>
                    Daily completed vs failed photo deliveries to Telegram
                  </CardDescription>
                </div>
                <div className="flex items-center gap-3 text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-brand" />
                    Completed
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
                    Failed
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <UploadActivityChart points={data.activityChart} />
              </CardContent>
            </Card>

            {/* Connections Column */}
            <div className="space-y-6">
              {/* Telegram Connection Status */}
              <Card>
                <CardHeader className="flex-row items-center justify-between">
                  <div>
                    <CardTitle>Telegram Channel</CardTitle>
                    <CardDescription>Private backup destination</CardDescription>
                  </div>
                  {data.telegramStatus.isConnected ? (
                    <Badge variant="success">
                      <Wifi aria-hidden="true" className="h-3 w-3" />
                      Connected
                    </Badge>
                  ) : (
                    <Badge variant="warning">
                      <WifiOff aria-hidden="true" className="h-3 w-3" />
                      {data.telegramStatus.configured
                        ? 'Unverified'
                        : 'Not Configured'}
                    </Badge>
                  )}
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">Channel</span>
                    <span className="truncate font-medium text-ink">
                      {data.telegramStatus.channelTitle ||
                        data.telegramStatus.channelId ||
                        '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">Bot</span>
                    <span className="truncate font-medium text-ink">
                      {data.telegramStatus.botUsername || '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">Upload Mode</span>
                    <Badge variant="brand">
                      {data.telegramStatus.uploadMode === 'DOCUMENT'
                        ? 'Original (sendDocument)'
                        : 'Compressed (sendPhoto)'}
                    </Badge>
                  </div>
                  {data.telegramStatus.lastError && (
                    <p className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-2 text-xs text-rose-600 dark:text-rose-400">
                      {data.telegramStatus.lastError}
                    </p>
                  )}
                  <Link
                    href="/settings"
                    className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-muted-surface px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
                  >
                    <Send aria-hidden="true" className="h-3.5 w-3.5" />
                    Configure Telegram Bot
                  </Link>
                </CardContent>
              </Card>

              {/* Android Device Status */}
              <Card>
                <CardHeader className="flex-row items-center justify-between">
                  <div>
                    <CardTitle>Android Devices</CardTitle>
                    <CardDescription>
                      MacroDroid & Tasker endpoints
                    </CardDescription>
                  </div>
                  <Badge
                    variant={
                      data.devicesSummary.autoBackupEnabled
                        ? 'success'
                        : 'neutral'
                    }
                  >
                    {data.devicesSummary.autoBackupEnabled
                      ? 'Auto-Backup On'
                      : 'Paused'}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted-surface p-3 text-center">
                    <div>
                      <p className="text-lg font-bold text-ink">
                        {data.devicesSummary.totalDevices}
                      </p>
                      <p className="text-[11px] text-ink-muted">Registered</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-ink">
                        {data.devicesSummary.activeDevices}
                      </p>
                      <p className="text-[11px] text-ink-muted">Active</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        {data.devicesSummary.onlineRecently}
                      </p>
                      <p className="text-[11px] text-ink-muted">Seen 24h</p>
                    </div>
                  </div>
                  {data.devicesSummary.devices.slice(0, 2).map((dev) => (
                    <div
                      key={dev.id}
                      className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Smartphone
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-brand"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">
                            {dev.name}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {dev.automationTool} • Last seen{' '}
                            {formatRelativeTime(dev.lastSeenAt)}
                          </p>
                        </div>
                      </div>
                      <Badge variant={dev.isActive ? 'success' : 'neutral'}>
                        {dev.isActive ? 'Active' : 'Revoked'}
                      </Badge>
                    </div>
                  ))}
                  <Link
                    href="/automation"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-muted-surface px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
                  >
                    Manage Automation & Keys
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Recent Backup Activity & Recent Photos */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Backup Activity</CardTitle>
                  <CardDescription>Latest audit & worker events</CardDescription>
                </div>
                <Link
                  href="/history"
                  className="text-xs font-medium text-brand hover:underline"
                >
                  View job history
                </Link>
              </CardHeader>
              <CardContent>
                {data.recentActivity.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    title="No activity yet"
                    description="Upload a photo or test your Telegram connection to see activity here."
                  />
                ) : (
                  <ul className="divide-y divide-line">
                    {data.recentActivity.slice(0, 7).map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{item.message}</p>
                          <p className="mt-0.5 text-[11px] text-ink-muted">
                            {item.action}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] text-ink-muted">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Photos</CardTitle>
                  <CardDescription>Latest files in your vault</CardDescription>
                </div>
                <Link
                  href="/library"
                  className="text-xs font-medium text-brand hover:underline"
                >
                  Open library
                </Link>
              </CardHeader>
              <CardContent>
                {data.recentFiles.length === 0 ? (
                  <EmptyState
                    icon={FileImage}
                    title="Your vault is empty"
                    description="Upload photos manually or configure MacroDroid/Tasker on your phone."
                  />
                ) : (
                  <ul className="divide-y divide-line">
                    {data.recentFiles.map((file) => (
                      <li
                        key={file.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-muted-surface">
                            {file.hasPreview ? (
                              <img
                                src={api.getPreviewUrl(file.id)}
                                alt={file.originalFilename}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-ink-muted">
                                <FileImage aria-hidden="true" className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-ink">
                              {file.originalFilename}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              {formatBytes(file.sizeBytes)} •{' '}
                              {formatSourceLabel(file.source)}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={file.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'brand' | 'success' | 'warning' | 'danger' | 'neutral';
}) {
  const toneClass = {
    brand: 'bg-brand-soft text-brand',
    success:
      'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    warning:
      'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
    danger: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
    neutral: 'bg-subtle text-ink-muted',
  }[tone];

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-ink-muted">{label}</p>
          <div className={`rounded-lg p-2 ${toneClass}`}>
            <Icon aria-hidden="true" className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {value}
        </p>
        <p className="mt-1 text-[11px] text-ink-muted">{hint}</p>
      </CardContent>
    </Card>
  );
}

function UploadActivityChart({
  points,
}: {
  points: Array<{ date: string; completed: number; failed: number; bytes: number }>;
}) {
  const maxVal = Math.max(
    1,
    ...points.map((p) => p.completed + p.failed),
  );

  return (
    <figure className="space-y-3">
      <div className="flex h-48 items-end gap-1.5 rounded-xl border border-line bg-muted-surface/40 p-4 sm:gap-2">
        {points.map((pt) => {
          const completedPct = Math.round((pt.completed / maxVal) * 100);
          const failedPct = Math.round((pt.failed / maxVal) * 100);
          const label = pt.date.slice(5);
          return (
            <div
              key={pt.date}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              title={`${pt.date}: ${pt.completed} completed, ${pt.failed} failed (${formatBytes(pt.bytes)})`}
            >
              <div className="flex w-full max-w-8 flex-1 flex-col justify-end gap-0.5">
                {pt.failed > 0 && (
                  <div
                    style={{ height: `${Math.max(8, failedPct)}%` }}
                    className="w-full rounded-t-sm bg-rose-500 transition-all"
                  />
                )}
                <div
                  style={{
                    height:
                      pt.completed > 0 ? `${Math.max(6, completedPct)}%` : '2px',
                  }}
                  className={`w-full rounded-t-sm transition-all ${
                    pt.completed > 0
                      ? 'bg-brand group-hover:bg-brand-hover'
                      : 'bg-line'
                  }`}
                />
              </div>
              <span className="text-[10px] text-ink-muted">{label}</span>
            </div>
          );
        })}
      </div>
      <figcaption className="sr-only">
        14-day bar chart showing daily completed and failed photo uploads.
      </figcaption>
    </figure>
  );
}
