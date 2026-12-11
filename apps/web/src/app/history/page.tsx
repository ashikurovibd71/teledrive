'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BACKUP_JOB_STATUSES,
  formatBytes,
  UPLOAD_SOURCES,
  type BackupJobDto,
} from '@televault/shared';
import {
  AlertCircle,
  Ban,
  History,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { useToast } from '@/components/providers';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ModalDialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatDateTime, formatSourceLabel } from '@/lib/utils';

export default function HistoryPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [search, setSearch] = useState('');
  const [errorJob, setErrorJob] = useState<BackupJobDto | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['jobs', 'history', page, status, source, search],
    queryFn: () =>
      api.listJobs({
        page,
        limit: 20,
        status: status || undefined,
        source: source || undefined,
        search: search.trim() || undefined,
      }),
    refetchInterval: 10_000,
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => api.retryJob(id),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Job re-queued for upload' });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Retry failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.cancelJob(id),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Job cancelled' });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Cancel failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const items = jobsQuery.data?.items ?? [];

  return (
    <AppShell
      title="Upload History"
      subtitle="Full audit log of backup queue jobs, Telegram message IDs, retries, and errors"
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => jobsQuery.refetch()}
          disabled={jobsQuery.isFetching}
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 ${jobsQuery.isFetching ? 'animate-spin' : ''}`}
          />
          Refresh
        </Button>
      }
    >
      <div className="space-y-6">
        <Card className="p-4">
          <search>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
              }}
              className="grid gap-3 sm:grid-cols-3"
            >
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                />
                <Input
                  type="search"
                  aria-label="Search upload history by filename"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search filename..."
                  className="pl-9"
                />
              </div>
              <Select
                aria-label="Filter by status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                {BACKUP_JOB_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by source"
                value={source}
                onChange={(e) => {
                  setSource(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All sources</option>
                {UPLOAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {formatSourceLabel(s)}
                  </option>
                ))}
              </Select>
            </form>
          </search>
        </Card>

        {jobsQuery.isLoading ? (
          <Skeleton className="h-80 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={History}
            title="No upload jobs found"
            description="Jobs appear here whenever photos are uploaded manually or from an Android automation device."
          />
        ) : (
          <Card className="overflow-hidden">
            <div
              tabIndex={0}
              role="region"
              aria-label="Upload history table"
              className="tv-table-wrapper tv-responsive-table"
            >
              <table className="w-full border-collapse text-left text-sm">
                <caption className="visually-hidden">
                  Photo backup job upload history
                </caption>
                <thead className="border-b border-line bg-muted-surface text-xs uppercase text-ink-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Upload Date
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Filename
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Source
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      File Size
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Telegram Msg ID
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((job) => (
                    <tr key={job.id} className="hover:bg-muted-surface/40">
                      <td
                        data-label="Upload Date"
                        className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted"
                      >
                        {formatDateTime(job.createdAt)}
                      </td>
                      <td data-label="Filename" className="px-4 py-3">
                        <span className="block max-w-56 truncate font-medium text-ink">
                          {job.backupFile.originalFilename}
                        </span>
                        {job.backupFile.deviceName && (
                          <span className="text-[11px] text-ink-muted">
                            Device: {job.backupFile.deviceName}
                          </span>
                        )}
                      </td>
                      <td
                        data-label="Source"
                        className="px-4 py-3 text-xs text-ink-muted"
                      >
                        {formatSourceLabel(job.backupFile.source)}
                      </td>
                      <td
                        data-label="File Size"
                        className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted"
                      >
                        {formatBytes(job.backupFile.sizeBytes)}
                      </td>
                      <td data-label="Status" className="px-4 py-3">
                        <StatusBadge status={job.status} />
                      </td>
                      <td
                        data-label="Telegram Msg ID"
                        className="px-4 py-3 font-mono text-xs text-ink"
                      >
                        {job.backupFile.telegramMessageId
                          ? `#${job.backupFile.telegramMessageId}`
                          : '—'}
                      </td>
                      <td
                        data-label="Actions"
                        className="px-4 py-3 text-right"
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {job.lastError && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setErrorJob(job)}
                            >
                              <AlertCircle
                                aria-hidden="true"
                                className="h-3.5 w-3.5 text-rose-500"
                              />
                              Error
                            </Button>
                          )}
                          {(job.status === 'FAILED' ||
                            job.status === 'CANCELLED') && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={retryMutation.isPending}
                              onClick={() => retryMutation.mutate(job.id)}
                            >
                              <RotateCcw
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                              />
                              Retry
                            </Button>
                          )}
                          {(job.status === 'QUEUED' ||
                            job.status === 'PROCESSING') && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={cancelMutation.isPending}
                              onClick={() => cancelMutation.mutate(job.id)}
                            >
                              <Ban aria-hidden="true" className="h-3.5 w-3.5" />
                              Cancel
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {jobsQuery.data && jobsQuery.data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line pt-4">
            <p className="text-xs text-ink-muted">
              Page {jobsQuery.data.page} of {jobsQuery.data.totalPages} (
              {jobsQuery.data.total} jobs)
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= jobsQuery.data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <ModalDialog
        open={Boolean(errorJob)}
        onClose={() => setErrorJob(null)}
        title="Job Error Details"
        description={errorJob?.backupFile.originalFilename}
      >
        {errorJob && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3.5 text-rose-700 dark:text-rose-300">
              <p className="font-semibold">Last Error Message</p>
              <p className="mt-1 whitespace-pre-wrap font-mono">
                {errorJob.lastError || 'No error recorded'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-muted-surface/50 p-3">
              <div>
                <p className="text-ink-muted">Attempts</p>
                <p className="font-medium text-ink">
                  {errorJob.attempts} / {errorJob.maxAttempts}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Idempotency Key</p>
                <p className="truncate font-mono text-ink">
                  {errorJob.idempotencyKey || '—'}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setErrorJob(null)}
              >
                Close
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  retryMutation.mutate(errorJob.id);
                  setErrorJob(null);
                }}
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                Retry Upload
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </AppShell>
  );
}
