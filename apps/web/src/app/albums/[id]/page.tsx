'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBytes, isVideoMime } from '@televault/shared';
import {
  ArrowLeft,
  BookOpen,
  CheckSquare,
  Download,
  FolderHeart,
  Frame,
  ImagePlus,
  Share2,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { useToast } from '@/components/providers';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';

export default function AlbumDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const albumId = params.id;

  const [showAddPicker, setShowAddPicker] = useState(false);
  const [addFileIds, setAddFileIds] = useState<Set<string>>(new Set());

  const albumQuery = useQuery({
    queryKey: ['albums', 'detail', albumId],
    queryFn: () => api.getAlbum(albumId),
    enabled: Boolean(albumId),
  });

  const libraryPickerQuery = useQuery({
    queryKey: ['library', 'picker'],
    queryFn: () => api.listLibrary({ page: 1, limit: 100 }),
    enabled: showAddPicker,
  });

  const deleteAlbumMutation = useMutation({
    mutationFn: () => api.deleteAlbum(albumId),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Album deleted' });
      queryClient.invalidateQueries({ queryKey: ['albums'] });
      router.push('/albums');
    },
  });

  const addFilesMutation = useMutation({
    mutationFn: () => api.addFilesToAlbum(albumId, Array.from(addFileIds)),
    onSuccess: (res) => {
      toast({
        variant: 'success',
        title: `Added ${res.added} item(s) to album`,
      });
      setShowAddPicker(false);
      setAddFileIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
  });

  const removeFileMutation = useMutation({
    mutationFn: (fileId: string) => api.removeFileFromAlbum(albumId, fileId),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Removed from album' });
      queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
  });

  const shareMutation = useMutation({
    mutationFn: () => api.createAlbumShareLink(albumId),
    onSuccess: async (res) => {
      const shareUrl = `${window.location.origin}/share/${res.token}`;
      await navigator.clipboard.writeText(shareUrl).catch(() => null);
      toast({
        variant: 'success',
        title: '1-hour Diary Share Link copied!',
        description: `Expires at ${new Date(res.expiresAt).toLocaleTimeString()}`,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to create share link',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const togglePick = (id: string) => {
    const next = new Set(addFileIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setAddFileIds(next);
  };

  const album = albumQuery.data;
  const pickerItems = libraryPickerQuery.data?.items ?? [];

  return (
    <AppShell
      title={album?.name || 'Album'}
      subtitle={
        album
          ? `${album.fileCount} item(s) in this album`
          : 'Loading album photos...'
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/albums"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink hover:bg-subtle"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Albums
          </Link>
          <Link
            href={`/albums/${albumId}/book`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-medium text-stone-950 hover:bg-amber-400"
          >
            <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
            Open Memory Book
          </Link>
          <Button
            variant="secondary"
            size="sm"
            disabled={shareMutation.isPending}
            onClick={() => shareMutation.mutate()}
          >
            <Share2 aria-hidden="true" className="h-3.5 w-3.5" />
            Share Diary (1h)
          </Button>
          <a
            href={api.getAlbumDownloadUrl(albumId)}
            download
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink hover:bg-subtle"
          >
            <Download aria-hidden="true" className="h-3.5 w-3.5" />
            Download ZIP
          </a>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowAddPicker((v) => !v)}
          >
            <ImagePlus aria-hidden="true" className="h-3.5 w-3.5" />
            Add Photos
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              if (
                window.confirm(
                  'Delete this album? Photos remain safe in your library.',
                )
              ) {
                deleteAlbumMutation.mutate();
              }
            }}
          >
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {showAddPicker && (
          <Card className="space-y-4 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">
                Select Photos to Add ({addFileIds.size} selected)
              </h2>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAddPicker(false)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={addFileIds.size === 0 || addFilesMutation.isPending}
                  onClick={() => addFilesMutation.mutate()}
                >
                  Add {addFileIds.size} Selected
                </Button>
              </div>
            </div>

            <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5 md:grid-cols-6">
              {pickerItems.map((file) => {
                const checked = addFileIds.has(file.id);
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => togglePick(file.id)}
                    className={`relative aspect-square overflow-hidden rounded-lg border-2 ${
                      checked ? 'border-brand' : 'border-transparent'
                    }`}
                  >
                    <img
                      src={api.getPreviewUrl(file.id)}
                      alt={file.originalFilename}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white">
                      {checked ? (
                        <CheckSquare className="h-3.5 w-3.5 text-blue-400" />
                      ) : (
                        <Square className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        )}

        {albumQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="aspect-4/3 w-full" />
            ))}
          </div>
        ) : !album || album.files.length === 0 ? (
          <EmptyState
            icon={FolderHeart}
            title="This album is empty"
            description="Click 'Add Photos' above to add photos from your library."
            action={
              <Button onClick={() => setShowAddPicker(true)}>
                <ImagePlus aria-hidden="true" className="h-4 w-4" />
                Add Photos
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {album.files.map((file) => (
              <Card key={file.id} className="group overflow-hidden">
                <div className="relative aspect-4/3 w-full overflow-hidden bg-muted-surface">
                  {isVideoMime(file.mimeType) ? (
                    <div className="relative h-full w-full">
                      <video
                        src={api.getPreviewUrl(file.id)}
                        controls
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
                      className="h-full w-full object-cover"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => removeFileMutation.mutate(file.id)}
                    aria-label={`Remove ${file.originalFilename} from album`}
                    className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">
                      {file.originalFilename}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {formatBytes(file.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={api.getPreviewUrl(file.id)}
                      download={file.originalFilename}
                      title="Download photo"
                      aria-label={`Download ${file.originalFilename}`}
                      className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                    >
                      <Download aria-hidden="true" className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      title="Share photo"
                      aria-label={`Share ${file.originalFilename}`}
                      onClick={async () => {
                        const url = `${window.location.origin}${api.getPreviewUrl(file.id)}`;
                        if (navigator.share) {
                          await navigator.share({
                            title: file.originalFilename,
                            url,
                          }).catch(() => null);
                        } else {
                          await navigator.clipboard.writeText(url).catch(() => null);
                          toast({ variant: 'success', title: 'Photo link copied' });
                        }
                      }}
                      className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                    >
                      <Share2 aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                    {!isVideoMime(file.mimeType) && (
                      <Link
                        href={`/frames?fileId=${file.id}`}
                        title="Style with Frame"
                        aria-label={`Frame ${file.originalFilename}`}
                        className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-brand"
                      >
                        <Frame aria-hidden="true" className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
