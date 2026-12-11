'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Share2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React from 'react';
import { DiaryBookViewer } from '@/components/albums/diary-book-viewer';
import { useToast } from '@/components/providers';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';

export default function AlbumDiaryBookPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const albumId = params.id;

  const albumQuery = useQuery({
    queryKey: ['albums', 'detail', albumId],
    queryFn: () => api.getAlbum(albumId),
    enabled: Boolean(albumId),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteAlbum(albumId),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Album deleted' });
      queryClient.invalidateQueries({ queryKey: ['albums'] });
      router.push('/albums');
    },
  });

  if (albumQuery.isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#181210] p-8">
        <Skeleton className="h-96 w-full max-w-4xl bg-stone-800/60" />
      </div>
    );
  }

  return (
    <DiaryBookViewer
      albumName={albumQuery.data?.name || 'Memory Diary'}
      files={albumQuery.data?.files ?? []}
      getImageUrl={(fileId) => api.getPreviewUrl(fileId)}
      leftActions={
        <Link
          href="/albums"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-white/10"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Albums
        </Link>
      }
      rightActions={
        <>
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await api.createAlbumShareLink(albumId);
                const url = `${window.location.origin}/share/${res.token}`;
                await navigator.clipboard.writeText(url).catch(() => null);
                toast({
                  variant: 'success',
                  title: '1-hour Diary Share Link copied!',
                });
              } catch {
                toast({ variant: 'error', title: 'Failed to create share link' });
              }
            }}
            aria-label="Share 1-hour diary link"
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-amber-100 hover:bg-white/10"
          >
            <Share2 aria-hidden="true" className="h-3.5 w-3.5" />
            Share (1h)
          </button>
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Delete this album? Photos remain safe in your library.',
                )
              ) {
                deleteMutation.mutate();
              }
            }}
            aria-label="Delete album"
            className="ml-1 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </>
      }
    />
  );
}
