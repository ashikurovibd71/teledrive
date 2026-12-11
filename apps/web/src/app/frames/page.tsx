'use client';

import { useQuery } from '@tanstack/react-query';
import { isVideoMime, type BackupFileDto } from '@televault/shared';
import {
  Bookmark,
  Download,
  Frame as FrameIcon,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Send,
  Sparkles,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { useToast } from '@/components/providers';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';

type FrameStyleId =
  | 'instagram-polaroid'
  | 'sticker-scrapbook'
  | 'black-shadowbox'
  | 'gold-wedding'
  | 'gallery-mat'
  | 'rosewood';

interface AestheticFrame {
  id: FrameStyleId;
  name: string;
  subtitle: string;
  outerBg: string;
  innerBorder: string;
  matBg: string;
  padding: number;
  bottomExtra: number;
}

const AESTHETIC_FRAMES: AestheticFrame[] = [
  {
    id: 'instagram-polaroid',
    name: 'Instagram Polaroid',
    subtitle: 'Black frame + tilted Insta card',
    outerBg: '#111111',
    innerBorder: '#e7e5e4',
    matBg: '#ebe4d8',
    padding: 56,
    bottomExtra: 95,
  },
  {
    id: 'sticker-scrapbook',
    name: 'Cute Sticker Frame',
    subtitle: 'White frame + butterflies & hearts',
    outerBg: '#ffffff',
    innerBorder: '#e2e8f0',
    matBg: '#f8fafc',
    padding: 52,
    bottomExtra: 80,
  },
  {
    id: 'black-shadowbox',
    name: 'Black Shadowbox',
    subtitle: 'Deep black museum frame',
    outerBg: '#0a0a0a',
    innerBorder: '#27272a',
    matBg: '#18181b',
    padding: 54,
    bottomExtra: 36,
  },
  {
    id: 'gold-wedding',
    name: 'Gold Wedding',
    subtitle: 'Royal gold & ivory mat',
    outerBg: '#3b2416',
    innerBorder: '#d4af37',
    matBg: '#fdf8ee',
    padding: 52,
    bottomExtra: 36,
  },
  {
    id: 'gallery-mat',
    name: 'Gallery Mat',
    subtitle: 'Minimalist fine-art border',
    outerBg: '#111827',
    innerBorder: '#cbd5e1',
    matBg: '#f8fafc',
    padding: 60,
    bottomExtra: 32,
  },
  {
    id: 'rosewood',
    name: 'Rosewood Heritage',
    subtitle: 'Deep mahogany & blush',
    outerBg: '#4a1c24',
    innerBorder: '#f3d5d8',
    matBg: '#fff5f5',
    padding: 50,
    bottomExtra: 44,
  },
];

function FramesStudioContent() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const initialFileId = searchParams.get('fileId');

  const [selectedFile, setSelectedFile] = useState<BackupFileDto | null>(null);
  const [selectedFrame, setSelectedFrame] = useState<AestheticFrame>(
    AESTHETIC_FRAMES[0]!,
  );
  const [caption, setCaption] = useState('Forever mine');
  const [downloading, setDownloading] = useState(false);

  const libraryQuery = useQuery({
    queryKey: ['library', 'frames-studio'],
    queryFn: () => api.listLibrary({ page: 1, limit: 60 }),
  });

  const images = (libraryQuery.data?.items ?? []).filter(
    (f) => !isVideoMime(f.mimeType) && f.hasPreview,
  );

  useEffect(() => {
    if (images.length === 0) return;
    if (initialFileId) {
      const found = images.find((f) => f.id === initialFileId);
      if (found) {
        setSelectedFile(found);
        return;
      }
    }
    if (!selectedFile) {
      setSelectedFile(images[0]!);
    }
  }, [images, initialFileId, selectedFile]);

  const handleDownloadFramed = async () => {
    if (!selectedFile || downloading) return;
    setDownloading(true);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not load image'));
        el.src = api.getPreviewUrl(selectedFile.id);
      });

      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const drawW = Math.round(img.width * scale);
      const drawH = Math.round(img.height * scale);

      const pad = selectedFrame.padding;
      const extraBottom = selectedFrame.bottomExtra;
      const canvasW = drawW + pad * 2;
      const canvasH = drawH + pad * 2 + extraBottom;

      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Outer frame
      ctx.fillStyle = selectedFrame.outerBg;
      ctx.fillRect(0, 0, canvasW, canvasH);

      // Inner mat
      const matInset = Math.round(pad * 0.45);
      ctx.fillStyle = selectedFrame.matBg;
      ctx.fillRect(
        matInset,
        matInset,
        canvasW - matInset * 2,
        canvasH - matInset * 2,
      );

      // Polaroid card background for Instagram / Sticker frames
      if (
        selectedFrame.id === 'instagram-polaroid' ||
        selectedFrame.id === 'sticker-scrapbook'
      ) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(
          pad - 14,
          pad - 14,
          drawW + 28,
          drawH + extraBottom + 14,
        );
      }

      // Inner accent border
      ctx.strokeStyle = selectedFrame.innerBorder;
      ctx.lineWidth = 3;
      ctx.strokeRect(pad - 2, pad - 2, drawW + 4, drawH + 4);

      // Photo
      ctx.drawImage(img, pad, pad, drawW, drawH);

      // Caption text
      const cleanCaption = caption.trim();
      if (cleanCaption) {
        ctx.fillStyle =
          selectedFrame.id === 'black-shadowbox' ? '#e4e4e7' : '#292524';
        ctx.font = 'italic 28px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          cleanCaption,
          canvasW / 2,
          pad + drawH + Math.max(44, extraBottom * 0.58),
        );
      }

      // Cute stickers on Sticker Scrapbook frame
      if (selectedFrame.id === 'sticker-scrapbook') {
        ctx.font = '44px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🦋', matInset + 8, matInset + 48);
        ctx.fillText('💖', matInset + 12, canvasH - matInset - 16);
        ctx.textAlign = 'right';
        ctx.fillText('🌈', canvasW - matInset - 10, canvasH - matInset - 16);
        ctx.fillText('✨', canvasW - matInset - 12, matInset + 48);
      }

      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      const base = selectedFile.originalFilename.replace(/\.[^.]+$/, '');
      a.download = `${base}-${selectedFrame.id}.png`;
      a.click();

      toast({
        variant: 'success',
        title: `Downloaded with ${selectedFrame.name}`,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to export framed photo',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <AppShell
      title="Frames Studio"
      subtitle="Pick any photo, style it with aesthetic frames, and download in high quality"
    >
      {libraryQuery.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : images.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title="No photos available"
          description="Upload photos first to style them with aesthetic frames."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Left: Live Framed Preview */}
          <div className="space-y-4 lg:col-span-3">
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>{selectedFrame.name}</CardTitle>
                  <CardDescription>{selectedFrame.subtitle}</CardDescription>
                </div>
                <Button
                  onClick={handleDownloadFramed}
                  disabled={!selectedFile || downloading}
                >
                  <Download aria-hidden="true" className="h-4 w-4" />
                  {downloading ? 'Rendering...' : 'Download Framed Photo'}
                </Button>
              </CardHeader>
              <CardContent className="flex min-h-[420px] items-center justify-center bg-muted-surface/50 p-6 sm:p-10">
                {selectedFile && (
                  <FrameLivePreview
                    frame={selectedFrame}
                    imageUrl={api.getPreviewUrl(selectedFile.id)}
                    alt={selectedFile.originalFilename}
                    caption={caption}
                  />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Frame Selector + Caption + Photo Picker */}
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles aria-hidden="true" className="h-4 w-4 text-brand" />
                  Choose Aesthetic Frame
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  {AESTHETIC_FRAMES.map((frame) => {
                    const active = frame.id === selectedFrame.id;
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => setSelectedFrame(frame)}
                        className={`rounded-xl border p-3 text-left transition-all ${
                          active
                            ? 'border-brand bg-brand-soft text-brand shadow-xs'
                            : 'border-line bg-card text-ink hover:bg-subtle'
                        }`}
                      >
                        <p className="text-xs font-semibold">{frame.name}</p>
                        <p className="mt-0.5 text-[11px] opacity-75">
                          {frame.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label
                    htmlFor="frame-caption"
                    className="mb-1 block text-xs font-medium text-ink"
                  >
                    Frame Caption (Optional)
                  </label>
                  <Input
                    id="frame-caption"
                    placeholder="Forever mine"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FrameIcon aria-hidden="true" className="h-4 w-4 text-brand" />
                  Select Photo
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto">
                  {images.map((file) => {
                    const active = selectedFile?.id === file.id;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => setSelectedFile(file)}
                        className={`aspect-square overflow-hidden rounded-lg border-2 ${
                          active ? 'border-brand' : 'border-transparent'
                        }`}
                      >
                        <img
                          src={api.getPreviewUrl(file.id)}
                          alt={file.originalFilename}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function FrameLivePreview({
  frame,
  imageUrl,
  alt,
  caption,
}: {
  frame: AestheticFrame;
  imageUrl: string;
  alt: string;
  caption: string;
}) {
  if (frame.id === 'instagram-polaroid') {
    return (
      <div className="max-w-sm rounded-sm bg-[#111111] p-4 shadow-2xl">
        <div className="bg-[#ebe4d8] p-5">
          <div className="-rotate-2 rounded-xs bg-white p-3 shadow-lg ring-1 ring-stone-200">
            <div className="mb-2 flex items-center justify-between text-[11px] text-stone-600">
              <span className="font-serif italic">{caption || 'Forever mine'}</span>
              <span>•••</span>
            </div>
            <img
              src={imageUrl}
              alt={alt}
              className="max-h-64 w-full object-contain"
            />
            <div className="mt-2.5 flex items-center justify-between text-stone-700">
              <div className="flex items-center gap-2.5">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                <MessageCircle className="h-3.5 w-3.5" />
                <Send className="h-3.5 w-3.5" />
              </div>
              <Bookmark className="h-3.5 w-3.5" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (frame.id === 'sticker-scrapbook') {
    return (
      <div className="relative max-w-sm rounded-sm bg-white p-4 pb-8 shadow-2xl ring-1 ring-stone-200">
        <span aria-hidden="true" className="absolute -left-3 -top-3 text-2xl">
          🦋
        </span>
        <span aria-hidden="true" className="absolute -right-2 -top-2 text-xl">
          ✨
        </span>
        <span aria-hidden="true" className="absolute -bottom-3 -left-2 text-2xl">
          💖
        </span>
        <span aria-hidden="true" className="absolute -bottom-3 -right-2 text-2xl">
          🌈
        </span>
        <div className="border border-stone-200 bg-slate-50 p-2">
          <img
            src={imageUrl}
            alt={alt}
            className="max-h-72 w-full object-contain"
          />
        </div>
        {caption && (
          <p className="mt-3 text-center font-serif text-xs italic text-stone-700">
            {caption}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: frame.outerBg }}
      className="max-w-sm rounded-sm p-3.5 shadow-2xl"
    >
      <div
        style={{
          backgroundColor: frame.matBg,
          borderColor: frame.innerBorder,
        }}
        className="border-2 p-3"
      >
        <img
          src={imageUrl}
          alt={alt}
          className="max-h-72 w-full object-contain"
        />
        {caption && (
          <p
            style={{
              color: frame.id === 'black-shadowbox' ? '#e4e4e7' : '#44403c',
            }}
            className="mt-2.5 text-center font-serif text-xs italic"
          >
            {caption}
          </p>
        )}
      </div>
    </div>
  );
}

export default function FramesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm">Loading Frames Studio...</div>}>
      <FramesStudioContent />
    </Suspense>
  );
}
