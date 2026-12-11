'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AlbumDto, BackupFileDto } from '@televault/shared';
import {
  BookOpen,
  CheckSquare,
  Edit3,
  FolderHeart,
  FolderPlus,
  ImagePlus,
  ScanFace,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import React, { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { useToast } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ModalDialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { detectFacesInImageUrl } from '@/lib/face-scanner';

export default function AlbumsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  // Create Manual Album Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [newAlbumDesc, setNewAlbumDesc] = useState('');
  const [selectedFileIds, setSelectedFileIds] = useState<Set<string>>(
    new Set(),
  );

  // Rename Album Modal
  const [renamingAlbum, setRenamingAlbum] = useState<AlbumDto | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Album Detail Modal
  const [openAlbumId, setOpenAlbumId] = useState<string | null>(null);

  // Add Photos to Existing Album Modal
  const [addingToAlbumId, setAddingToAlbumId] = useState<string | null>(null);
  const [addFileIds, setAddFileIds] = useState<Set<string>>(new Set());

  const albumsQuery = useQuery({
    queryKey: ['albums'],
    queryFn: api.listAlbums,
  });

  const unscannedQuery = useQuery({
    queryKey: ['albums', 'unscanned-count'],
    queryFn: () => api.getUnscannedImages(1),
  });

  const libraryPickerQuery = useQuery({
    queryKey: ['library', 'picker'],
    queryFn: () => api.listLibrary({ page: 1, limit: 100 }),
    enabled: createOpen || Boolean(addingToAlbumId),
  });

  const albumDetailQuery = useQuery({
    queryKey: ['albums', 'detail', openAlbumId],
    queryFn: () => api.getAlbum(openAlbumId!),
    enabled: Boolean(openAlbumId),
  });

  const handleScanFaces = async () => {
    if (scanning) return;
    setScanning(true);
    let processed = 0;
    let totalCreated = 0;

    try {
      const firstBatch = await api.getUnscannedImages(20);
      if (firstBatch.items.length === 0) {
        toast({
          variant: 'info',
          title: 'All photos are already scanned for faces',
        });
        setScanning(false);
        return;
      }

      const totalToScan = firstBatch.remaining;
      setScanProgress({ done: 0, total: totalToScan });

      let batch: BackupFileDto[] = firstBatch.items;
      while (batch.length > 0) {
        for (const file of batch) {
          try {
            const faces = await detectFacesInImageUrl(
              api.getPreviewUrl(file.id),
            );
            const res = await api.indexFaces({
              fileId: file.id,
              faces,
            });
            totalCreated += res.createdAlbums;
          } catch {
            // Mark unscannable image as scanned with 0 faces so loop doesn't stall
            await api.indexFaces({ fileId: file.id, faces: [] }).catch(() => null);
          }
          processed += 1;
          setScanProgress({ done: processed, total: totalToScan });
        }

        const next = await api.getUnscannedImages(20);
        batch = next.items;
      }

      toast({
        variant: 'success',
        title: `Face scan complete (${processed} photos)`,
        description:
          totalCreated > 0
            ? `Created ${totalCreated} new People album(s). Click Rename to label them!`
            : 'Matched faces to existing People albums.',
      });

      queryClient.invalidateQueries({ queryKey: ['albums'] });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Face scan failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setScanning(false);
      setScanProgress(null);
    }
  };

  const createMutation = useMutation({
    mutationFn: () =>
      api.createAlbum({
        name: newAlbumName.trim(),
        description: newAlbumDesc.trim() || undefined,
        fileIds: Array.from(selectedFileIds),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Album created' });
      setCreateOpen(false);
      setNewAlbumName('');
      setNewAlbumDesc('');
      setSelectedFileIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to create album',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const renameMutation = useMutation({
    mutationFn: () =>
      api.updateAlbum(renamingAlbum!.id, { name: renameValue.trim() }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Album renamed' });
      setRenamingAlbum(null);
      queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Rename failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteAlbum(id),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Album deleted' });
      setOpenAlbumId(null);
      queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
  });

  const addFilesMutation = useMutation({
    mutationFn: () =>
      api.addFilesToAlbum(addingToAlbumId!, Array.from(addFileIds)),
    onSuccess: (res) => {
      toast({
        variant: 'success',
        title: `Added ${res.added} photo(s) to album`,
      });
      setAddingToAlbumId(null);
      setAddFileIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
  });

  const removeFileMutation = useMutation({
    mutationFn: ({ albumId, fileId }: { albumId: string; fileId: string }) =>
      api.removeFileFromAlbum(albumId, fileId),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Removed from album' });
      queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
  });

  const albums = albumsQuery.data ?? [];
  const faceAlbums = albums.filter((a) => a.isAutoFace);
  const manualAlbums = albums.filter((a) => !a.isAutoFace);
  const unscannedCount = unscannedQuery.data?.remaining ?? 0;

  const pickerItems = libraryPickerQuery.data?.items ?? [];

  const toggleSelection = (
    set: Set<string>,
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
  ) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  };

  return (
    <AppShell
      title="Albums"
      subtitle="Create custom photo albums and view them in your realistic Memory Book diary"
      actions={
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <FolderPlus aria-hidden="true" className="h-3.5 w-3.5" />
          Create Album
        </Button>
      }
    >
      <div className="space-y-8">
        {/* Manual Albums */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderHeart aria-hidden="true" className="h-4 w-4 text-brand" />
              <h2 className="text-base font-semibold text-ink">
                My Albums (Manual)
              </h2>
            </div>
            <span className="text-xs text-ink-muted">
              {manualAlbums.length} album(s)
            </span>
          </div>

          {manualAlbums.length === 0 ? (
            <EmptyState
              icon={FolderPlus}
              title="No manual albums yet"
              description="Create a custom album and manually pick photos from your library."
              action={
                <Button onClick={() => setCreateOpen(true)}>
                  <FolderPlus aria-hidden="true" className="h-4 w-4" />
                  Create Manual Album
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {manualAlbums.map((album) => (
                <AlbumCard
                  key={album.id}
                  album={album}
                  onDelete={() => {
                    if (window.confirm(`Delete album "${album.name}"?`)) {
                      deleteMutation.mutate(album.id);
                    }
                  }}
                  onRename={() => {
                    setRenamingAlbum(album);
                    setRenameValue(album.name);
                  }}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Create Manual Album Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Album"
        description="Name your album and select photos to include"
        className="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newAlbumName.trim()) createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="album-name"
              className="mb-1 block text-xs font-medium text-ink"
            >
              Album Name
            </label>
            <Input
              id="album-name"
              required
              placeholder="e.g. Cox's Bazar Trip"
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-ink">
                Select Photos ({selectedFileIds.size} selected)
              </span>
              {pickerItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedFileIds.size === pickerItems.length) {
                      setSelectedFileIds(new Set());
                    } else {
                      setSelectedFileIds(new Set(pickerItems.map((i) => i.id)));
                    }
                  }}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  {selectedFileIds.size === pickerItems.length
                    ? 'Deselect All'
                    : 'Select All'}
                </button>
              )}
            </div>

            <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-4">
              {pickerItems.map((file) => {
                const checked = selectedFileIds.has(file.id);
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() =>
                      toggleSelection(
                        selectedFileIds,
                        setSelectedFileIds,
                        file.id,
                      )
                    }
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
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!newAlbumName.trim() || createMutation.isPending}
            >
              Create Album
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Rename Album Modal */}
      <ModalDialog
        open={Boolean(renamingAlbum)}
        onClose={() => setRenamingAlbum(null)}
        title="Rename Album"
        description={
          renamingAlbum?.isAutoFace
            ? 'Give this detected person a name'
            : 'Update album name'
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (renameValue.trim()) renameMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="rename-input"
              className="mb-1 block text-xs font-medium text-ink"
            >
              Album Name
            </label>
            <Input
              id="rename-input"
              required
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setRenamingAlbum(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!renameValue.trim() || renameMutation.isPending}
            >
              Save Name
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Album Detail Modal */}
      <ModalDialog
        open={Boolean(openAlbumId)}
        onClose={() => setOpenAlbumId(null)}
        title={albumDetailQuery.data?.name || 'Album'}
        description={`${albumDetailQuery.data?.fileCount ?? 0} item(s)`}
        className="max-w-3xl"
      >
        {albumDetailQuery.isLoading ? (
          <Skeleton className="h-60 w-full" />
        ) : albumDetailQuery.data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setAddingToAlbumId(albumDetailQuery.data.id);
                  setAddFileIds(new Set());
                }}
              >
                <ImagePlus aria-hidden="true" className="h-3.5 w-3.5" />
                Add Photos
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => deleteMutation.mutate(albumDetailQuery.data.id)}
              >
                <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                Delete Album
              </Button>
            </div>

            {albumDetailQuery.data.files.length === 0 ? (
              <EmptyState
                icon={FolderHeart}
                title="Album is empty"
                description="Click 'Add Photos' to add photos from your library."
              />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {albumDetailQuery.data.files.map((file) => (
                  <div
                    key={file.id}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-muted-surface"
                  >
                    <img
                      src={api.getPreviewUrl(file.id)}
                      alt={file.originalFilename}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        removeFileMutation.mutate({
                          albumId: albumDetailQuery.data.id,
                          fileId: file.id,
                        })
                      }
                      aria-label={`Remove ${file.originalFilename} from album`}
                      className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
                    >
                      <X aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </ModalDialog>

      {/* Add Photos to Existing Album Modal */}
      <ModalDialog
        open={Boolean(addingToAlbumId)}
        onClose={() => setAddingToAlbumId(null)}
        title="Add Photos to Album"
        description="Select photos from your library"
        className="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-4">
            {pickerItems.map((file) => {
              const checked = addFileIds.has(file.id);
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() =>
                    toggleSelection(addFileIds, setAddFileIds, file.id)
                  }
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
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setAddingToAlbumId(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={addFileIds.size === 0 || addFilesMutation.isPending}
              onClick={() => addFilesMutation.mutate()}
            >
              Add {addFileIds.size} Photo(s)
            </Button>
          </div>
        </div>
      </ModalDialog>
    </AppShell>
  );
}

function AlbumCard({
  album,
  onDelete,
  onRename,
}: {
  album: AlbumDto;
  onDelete: () => void;
  onRename: () => void;
}) {
  return (
    <Card className="overflow-hidden transition-all hover:border-brand/50 hover:shadow-md">
      <Link href={`/albums/${album.id}`} className="block w-full text-left">
        <div className="relative aspect-4/3 w-full overflow-hidden bg-muted-surface">
          {album.coverFileId ? (
            <img
              src={api.getPreviewUrl(album.coverFileId)}
              alt={album.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-ink-muted">
              <FolderHeart aria-hidden="true" className="h-8 w-8" />
            </div>
          )}
          <div className="absolute right-2 top-2">
            <Badge variant={album.isAutoFace ? 'brand' : 'neutral'}>
              {album.isAutoFace ? (
                <>
                  <UserCheck aria-hidden="true" className="h-3 w-3" />
                  Face
                </>
              ) : (
                'Manual'
              )}
            </Badge>
          </div>
        </div>
      </Link>
      <CardContent className="flex items-center justify-between gap-2 p-3">
        <Link
          href={`/albums/${album.id}`}
          className="min-w-0 flex-1 text-left"
        >
          <p className="truncate text-sm font-semibold text-ink">
            {album.name}
          </p>
          <p className="text-xs text-ink-muted">{album.fileCount} item(s)</p>
        </Link>
        <div className="flex items-center gap-1">
          <Link
            href={`/albums/${album.id}/book`}
            title="Open Memory Book Diary"
            aria-label={`Open ${album.name} as Memory Book`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-amber-600 hover:bg-subtle dark:text-amber-400"
          >
            <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={onRename}
            aria-label={`Rename ${album.name}`}
          >
            <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onDelete}
            aria-label={`Delete ${album.name}`}
            className="text-rose-600 hover:text-rose-700"
          >
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
