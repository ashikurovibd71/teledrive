'use client';

import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import { useParams } from 'next/navigation';
import React from 'react';
import { DiaryBookViewer } from '@/components/albums/diary-book-viewer';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';

export default function SharedDiaryPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const sharedQuery = useQuery({
    queryKey: ['shared-album', token],
    queryFn: () => api.getSharedAlbum(token),
    retry: false,
  });

  if (sharedQuery.isError) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#181210] px-4 text-center text-stone-100">
        <div className="max-w-md rounded-2xl border border-amber-200/15 bg-stone-900 p-8 shadow-2xl">
          <Clock aria-hidden="true" className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="mt-4 font-serif text-xl font-semibold text-amber-50">
            Shared Diary Link Expired
          </h1>
          <p className="mt-2 text-xs text-stone-400">
            This temporary Memory Diary link is valid for 1 hour and is no
            longer available.
          </p>
        </div>
      </main>
    );
  }

  if (sharedQuery.isLoading || !sharedQuery.data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#181210] p-8">
        <Skeleton className="h-96 w-full max-w-4xl bg-stone-800/60" />
      </div>
    );
  }

  return (
    <DiaryBookViewer
      albumName={sharedQuery.data.name}
      files={sharedQuery.data.files}
      getImageUrl={(fileId) => api.getSharedPreviewUrl(token, fileId)}
    />
  );
}
