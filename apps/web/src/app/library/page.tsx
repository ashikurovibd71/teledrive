'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatBytes,
  isVideoMime,
  UPLOAD_SOURCES,
  type BackupFileDto,
} from '@televault/shared';
import {
  Calendar,
  Download,
  ExternalLink,
  FileImage,
  Frame,
  Grid,
  Info,
  List,
  Search,
  Share2,
  Trash2,
  Video,
} from 'lucide-react';
import Link from 'next/link';
import React, { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { useToast } from '@/components/providers';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ModalDialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatDateTime, formatSourceLabel } from '@/lib/utils';

export default function LibraryPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedFile, setSelectedFile] = useState<BackupFileDto | null>(null);

  const libraryQuery = useQuery({
    queryKey: ['library', page, search, source, dateFrom, dateTo],
    queryFn: () =>
      api.listLibrary({
        page,
        limit: 24,
        search: search.trim() || undefined,
        source: source || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteFile(id),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Photo record deleted from TeleVault',
      });
      setSelectedFile(null);
      queryClient.invalidateQueries({ queryKey: ['library'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to delete record',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const items = libraryQuery.data?.items ?? [];

  return (
    <AppShell
      title="Photo Library"
      subtitle="Browse, search, and inspect photos backed up to your private Telegram channel"
      actions={
        <div
          role="group"
          aria-label="Library view mode"
          className="inline-flex rounded-lg border border-line bg-card p-0.5"
        >
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-pressed={viewMode === 'grid'}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${
              viewMode === 'grid'
                ? 'bg-brand-soft text-brand'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Grid aria-hidden="true" className="h-3.5 w-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${
              viewMode === 'list'
                ? 'bg-brand-soft text-brand'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <List aria-hidden="true" className="h-3.5 w-3.5" />
            List
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Search and Filters */}
        <Card className="p-4">
          <search>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
              }}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="lg:col-span-2">
                <label htmlFor="lib-search" className="visually-hidden">
                  Search by filename or SHA-256 hash
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  />
                  <Input
                    id="lib-search"
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search filename or SHA-256 hash..."
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lib-source" className="visually-hidden">
                  Filter by upload source
                </label>
                <Select
                  id="lib-source"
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
              </div>

              <div>
                <label htmlFor="lib-date-from" className="visually-hidden">
                  From date
                </label>
                <Input
                  id="lib-date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div>
                <label htmlFor="lib-date-to" className="visually-hidden">
                  To date
                </label>
                <Input
                  id="lib-date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </form>
          </search>
        </Card>

        {/* Results */}
        {libraryQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={FileImage}
            title="No photos match your filters"
            description="Try clearing search filters or upload new photos in the Upload Center."
            action={
              (search || source || dateFrom || dateTo) && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('');
                    setSource('');
                    setDateFrom('');
                    setDateTo('');
                    setPage(1);
                  }}
                >
                  Reset filters
                </Button>
              )
            }
          />
        ) : viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {items.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => setSelectedFile(file)}
                className="group overflow-hidden rounded-xl border border-line bg-card text-left shadow-xs transition-all hover:border-brand/50 hover:shadow-md"
              >
                <div className="relative aspect-4/3 w-full overflow-hidden bg-muted-surface">
                  {file.hasPreview ? (
                    isVideoMime(file.mimeType) ? (
                      <div className="relative h-full w-full">
                        <video
                          src={api.getPreviewUrl(file.id)}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          <Video aria-hidden="true" className="h-3 w-3" />
                          Video
                        </span>
                      </div>
                    ) : (
                      <img
                        src={api.getPreviewUrl(file.id)}
                        alt={file.originalFilename}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-muted">
                      <FileImage aria-hidden="true" className="h-8 w-8" />
                    </div>
                  )}
                  <div className="absolute right-2 top-2">
                    <StatusBadge status={file.status} />
                  </div>
                </div>
                <div className="space-y-1 p-3">
                  <p className="truncate text-sm font-medium text-ink">
                    {file.originalFilename}
                  </p>
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>{formatBytes(file.sizeBytes)}</span>
                    <span>{formatSourceLabel(file.source)}</span>
                  </div>
                  {file.telegramMessageId && (
                    <p className="text-[11px] text-brand">
                      Telegram Msg #{file.telegramMessageId}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        ) : (
          <Card className="overflow-hidden">
            <div
              tabIndex={0}
              role="region"
              aria-label="Photo library list"
              className="tv-table-wrapper tv-responsive-table"
            >
              <table className="w-full border-collapse text-left text-sm">
                <caption className="visually-hidden">
                  Backed up photo library files
                </caption>
                <thead className="border-b border-line bg-muted-surface text-xs uppercase text-ink-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Photo
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Source
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Size
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Telegram Ref
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Uploaded
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((file) => (
                    <tr key={file.id} className="hover:bg-muted-surface/40">
                      <td data-label="Photo" className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-muted-surface">
                            {file.hasPreview ? (
                              isVideoMime(file.mimeType) ? (
                                <div className="flex h-full w-full items-center justify-center bg-brand-soft text-brand">
                                  <Video aria-hidden="true" className="h-4 w-4" />
                                </div>
                              ) : (
                                <img
                                  src={api.getPreviewUrl(file.id)}
                                  alt={file.originalFilename}
                                  className="h-full w-full object-cover"
                                />
                              )
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-ink-muted">
                                <FileImage aria-hidden="true" className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <span className="max-w-52 truncate font-medium text-ink">
                            {file.originalFilename}
                          </span>
                        </div>
                      </td>
                      <td data-label="Source" className="px-4 py-3 text-xs text-ink-muted">
                        {formatSourceLabel(file.source)}
                      </td>
                      <td data-label="Size" className="px-4 py-3 text-xs text-ink-muted">
                        {formatBytes(file.sizeBytes)}
                      </td>
                      <td data-label="Status" className="px-4 py-3">
                        <StatusBadge status={file.status} />
                      </td>
                      <td data-label="Telegram Ref" className="px-4 py-3 text-xs font-mono text-ink">
                        {file.telegramMessageId
                          ? `#${file.telegramMessageId}`
                          : '—'}
                      </td>
                      <td data-label="Uploaded" className="px-4 py-3 text-xs text-ink-muted">
                        {formatDateTime(file.createdAt)}
                      </td>
                      <td data-label="Details" className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedFile(file)}
                        >
                          <Info aria-hidden="true" className="h-3.5 w-3.5" />
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Pagination */}
        {libraryQuery.data && libraryQuery.data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line pt-4">
            <p className="text-xs text-ink-muted">
              Page {libraryQuery.data.page} of {libraryQuery.data.totalPages} (
              {libraryQuery.data.total} files)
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
                disabled={page >= libraryQuery.data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* File Details Lightbox Dialog */}
      <ModalDialog
        open={Boolean(selectedFile)}
        onClose={() => setSelectedFile(null)}
        title={selectedFile?.originalFilename || 'Photo Details'}
        description="Metadata, SHA-256 integrity hash, and Telegram message reference"
        className="max-w-2xl"
      >
        {selectedFile && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-line bg-muted-surface">
              {selectedFile.hasPreview ? (
                isVideoMime(selectedFile.mimeType) ? (
                  <video
                    src={api.getPreviewUrl(selectedFile.id)}
                    controls
                    playsInline
                    className="max-h-80 w-full bg-black object-contain"
                  />
                ) : (
                  <img
                    src={api.getPreviewUrl(selectedFile.id)}
                    alt={selectedFile.originalFilename}
                    className="max-h-80 w-full object-contain"
                  />
                )
              ) : (
                <div className="flex h-48 items-center justify-center text-ink-muted">
                  <FileImage aria-hidden="true" className="h-10 w-10" />
                </div>
              )}
            </div>

            <dl className="grid gap-3 rounded-xl border border-line bg-muted-surface/50 p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-ink-muted">Original Filename</dt>
                <dd className="mt-0.5 break-all font-medium text-ink">
                  {selectedFile.originalFilename}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Status</dt>
                <dd className="mt-0.5">
                  <StatusBadge status={selectedFile.status} />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">File Size & MIME</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {formatBytes(selectedFile.sizeBytes)} • {selectedFile.mimeType}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Upload Source</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {formatSourceLabel(selectedFile.source)}
                  {selectedFile.deviceName ? ` (${selectedFile.deviceName})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Telegram Message ID</dt>
                <dd className="mt-0.5 font-mono font-medium text-brand">
                  {selectedFile.telegramMessageId
                    ? `#${selectedFile.telegramMessageId}`
                    : 'Not yet delivered'}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Telegram Chat ID</dt>
                <dd className="mt-0.5 font-mono text-ink">
                  {selectedFile.telegramChatId || '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-ink-muted">SHA-256 Digest</dt>
                <dd className="mt-0.5 break-all font-mono text-[11px] text-ink">
                  {selectedFile.sha256Hash}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Uploaded At</dt>
                <dd className="mt-0.5 text-ink">
                  {formatDateTime(selectedFile.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Delivery Mode</dt>
                <dd className="mt-0.5">
                  <Badge variant="neutral">{selectedFile.uploadMode}</Badge>
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={api.getPreviewUrl(selectedFile.id)}
                  download={selectedFile.originalFilename}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink hover:bg-subtle"
                >
                  <Download aria-hidden="true" className="h-3.5 w-3.5" />
                  Download
                </a>
                {!isVideoMime(selectedFile.mimeType) && (
                  <Link
                    href={`/frames?fileId=${selectedFile.id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink hover:bg-subtle"
                  >
                    <Frame aria-hidden="true" className="h-3.5 w-3.5" />
                    Frame & Download
                  </Link>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const url = `${window.location.origin}${api.getPreviewUrl(selectedFile.id)}`;
                    if (navigator.share) {
                      await navigator.share({
                        title: selectedFile.originalFilename,
                        url,
                      }).catch(() => null);
                    } else {
                      await navigator.clipboard.writeText(url).catch(() => null);
                      toast({ variant: 'success', title: 'Photo link copied' });
                    }
                  }}
                >
                  <Share2 aria-hidden="true" className="h-3.5 w-3.5" />
                  Share
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(selectedFile.id)}
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedFile(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </AppShell>
  );
}
