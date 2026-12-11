'use client';

import type { AlbumDetailDto } from '@televault/shared';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Music,
  Pause,
  Play,
  Plus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

interface TrackItem {
  id: string;
  name: string;
  type: 'synth-piano' | 'synth-warm' | 'custom';
  url?: string;
}

const BUILTIN_TRACKS: TrackItem[] = [
  { id: 'synth-piano', name: 'Soft Wedding Piano (Built-in)', type: 'synth-piano' },
  { id: 'synth-warm', name: 'Warm Nostalgic Chimes (Built-in)', type: 'synth-warm' },
];

export function MemoryBookModal({
  album,
  open,
  onClose,
}: {
  album: AlbumDetailDto | null;
  open: boolean;
  onClose: () => void;
}) {
  const [pageIndex, setPageIndex] = useState(0); // 0 = Cover, 1..N = Photo pages
  const [flipDirection, setFlipDirection] = useState<'next' | 'prev'>('next');
  const [tracks, setTracks] = useState<TrackItem[]>(BUILTIN_TRACKS);
  const [selectedTrackId, setSelectedTrackId] = useState<string>('synth-piano');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const synthCtxRef = useRef<AudioContext | null>(null);
  const synthTimerRef = useRef<number | null>(null);

  const files = album?.files ?? [];
  // 2 photos per spread on desktop, or 1-2 per page; using 2 photos per spread feels like a real wedding diary!
  const spreads: Array<typeof files> = [];
  for (let i = 0; i < files.length; i += 2) {
    spreads.push(files.slice(i, i + 2));
  }
  const totalPages = spreads.length; // 0 = cover, 1..totalPages = spreads

  useEffect(() => {
    if (open) {
      setPageIndex(0);
    } else {
      stopAllAudio();
    }
    return () => {
      stopAllAudio();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const stopSynth = () => {
    if (synthTimerRef.current !== null) {
      window.clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    if (synthCtxRef.current) {
      void synthCtxRef.current.close().catch(() => null);
      synthCtxRef.current = null;
    }
  };

  const stopAllAudio = () => {
    stopSynth();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  };

  const startSynth = (mode: 'synth-piano' | 'synth-warm') => {
    stopSynth();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    synthCtxRef.current = ctx;

    // Gentle major-9th arpeggio notes (C4, E4, G4, B4, D5, E5, G5)
    const notes =
      mode === 'synth-piano'
        ? [261.63, 329.63, 392.0, 493.88, 587.33, 493.88, 392.0, 329.63]
        : [220.0, 277.18, 329.63, 440.0, 493.88, 440.0, 329.63, 277.18];

    let step = 0;
    const playNote = () => {
      if (!synthCtxRef.current || isMuted) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = mode === 'synth-piano' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(notes[step % notes.length]!, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.6);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.65);
      step += 1;
    };

    playNote();
    synthTimerRef.current = window.setInterval(playNote, 950);
  };

  const playSelectedTrack = async (trackId: string) => {
    const track = tracks.find((t) => t.id === trackId);
    if (!track) return;

    stopSynth();
    if (audioRef.current) {
      audioRef.current.pause();
    }

    if (track.type === 'custom' && track.url) {
      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.loop = true;
      }
      audioRef.current.src = track.url;
      audioRef.current.muted = isMuted;
      await audioRef.current.play().catch(() => null);
      setIsPlaying(true);
    } else {
      startSynth(track.type === 'synth-warm' ? 'synth-warm' : 'synth-piano');
      setIsPlaying(true);
    }
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopAllAudio();
    } else {
      void playSelectedTrack(selectedTrackId);
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
  };

  const handleAddCustomSong = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const id = `custom-${Date.now()}`;
    const newTrack: TrackItem = {
      id,
      name: file.name.replace(/\.[^.]+$/, ''),
      type: 'custom',
      url,
    };
    setTracks((prev) => [...prev, newTrack]);
    setSelectedTrackId(id);
    void playSelectedTrack(id);
    e.target.value = '';
  };

  const goNext = () => {
    if (pageIndex < totalPages) {
      setFlipDirection('next');
      setPageIndex((p) => p + 1);
      if (pageIndex === 0 && !isPlaying) {
        void playSelectedTrack(selectedTrackId);
      }
    }
  };

  const goPrev = () => {
    if (pageIndex > 0) {
      setFlipDirection('prev');
      setPageIndex((p) => p - 1);
    }
  };

  if (!open || !album) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${album.name} Memory Book`}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-slate-950/90 p-3 backdrop-blur-md sm:p-6"
    >
      {/* Top Bar: Album Title + Music Controls + Close */}
      <div className="flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/80 px-4 py-2.5 text-white shadow-lg">
        <div className="flex items-center gap-2.5">
          <BookOpen aria-hidden="true" className="h-4 w-4 text-amber-300" />
          <span className="text-sm font-semibold tracking-wide">
            {album.name}
          </span>
          <span className="text-xs text-slate-400">
            • {pageIndex === 0 ? 'Cover' : `Page ${pageIndex} of ${totalPages}`}
          </span>
        </div>

        {/* Music Selector & Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <Music aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
          <select
            aria-label="Select background song"
            value={selectedTrackId}
            onChange={(e) => {
              setSelectedTrackId(e.target.value);
              if (isPlaying) void playSelectedTrack(e.target.value);
            }}
            className="max-w-44 rounded-lg border border-white/15 bg-slate-800 px-2.5 py-1 text-xs text-white focus:outline-none"
          >
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            className="visually-hidden"
            onChange={handleAddCustomSong}
          />
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-slate-700"
          >
            <Plus aria-hidden="true" className="h-3 w-3" />
            Add Song
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause music' : 'Play music'}
            className="rounded-lg bg-amber-500/20 p-1.5 text-amber-300 hover:bg-amber-500/30"
          >
            {isPlaying ? (
              <Pause aria-hidden="true" className="h-3.5 w-3.5" />
            ) : (
              <Play aria-hidden="true" className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute music' : 'Mute music'}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
          >
            {isMuted ? (
              <VolumeX aria-hidden="true" className="h-3.5 w-3.5" />
            ) : (
              <Volume2 aria-hidden="true" className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close diary book"
            className="ml-1 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Book Stage */}
      <div className="my-auto flex w-full max-w-5xl items-center justify-center py-4">
        {pageIndex === 0 ? (
          /* Wedding Diary Cover */
          <div className="relative flex w-full max-w-md flex-col items-center justify-center rounded-r-2xl rounded-l-md border-4 border-amber-200/30 bg-gradient-to-br from-rose-950 via-amber-950 to-stone-900 p-10 text-center text-amber-50 shadow-[0_25px_70px_rgba(0,0,0,0.75)]">
            <div className="mb-4 h-16 w-16 rounded-full border border-amber-300/40 bg-amber-500/10 p-4">
              <BookOpen aria-hidden="true" className="h-full w-full text-amber-300" />
            </div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-amber-300/80">
              Memory Diary
            </p>
            <h2 className="mt-2 font-serif text-3xl font-bold tracking-tight text-white">
              {album.name}
            </h2>
            <p className="mt-2 text-xs text-amber-100/70">
              {files.length} cherished moment{files.length === 1 ? '' : 's'}
            </p>
            {totalPages > 0 ? (
              <Button
                onClick={goNext}
                className="mt-8 bg-amber-500 text-slate-950 hover:bg-amber-400"
              >
                Open Diary
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            ) : (
              <p className="mt-6 text-xs text-amber-200/70">
                Add photos to this album to flip through pages.
              </p>
            )}
          </div>
        ) : (
          /* Open Two-Page Wedding Diary Spread */
          <div
            key={pageIndex}
            className={`grid w-full max-w-4xl gap-4 rounded-2xl border border-amber-900/30 bg-[#fdf8f0] p-4 text-stone-800 shadow-[0_25px_70px_rgba(0,0,0,0.7)] sm:grid-cols-2 sm:gap-6 sm:p-8 ${
              flipDirection === 'next'
                ? 'animate-in fade-in slide-in-from-right-4 duration-300'
                : 'animate-in fade-in slide-in-from-left-4 duration-300'
            }`}
          >
            {(spreads[pageIndex - 1] ?? []).map((file, idx) => (
              <figure
                key={file.id}
                className={`relative flex flex-col items-center rounded-sm bg-white p-3 pb-5 shadow-md ring-1 ring-stone-200 ${
                  idx % 2 === 0 ? '-rotate-1' : 'rotate-1'
                } transition-transform hover:rotate-0`}
              >
                {/* Aesthetic corner tape */}
                <span
                  aria-hidden="true"
                  className="absolute -top-2 left-1/2 h-4 w-14 -translate-x-1/2 rotate-1 bg-amber-200/70 shadow-xs"
                />
                <div className="aspect-4/3 w-full overflow-hidden bg-stone-100">
                  <img
                    src={api.getPreviewUrl(file.id)}
                    alt={file.originalFilename}
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="mt-3 text-center font-serif text-xs text-stone-600">
                  {file.originalFilename.replace(/\.[^.]+$/, '')}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Page Flipping Controls */}
      <div className="flex items-center gap-4 rounded-full border border-white/10 bg-slate-900/80 px-4 py-2 text-white">
        <Button
          variant="ghost"
          size="sm"
          disabled={pageIndex === 0}
          onClick={goPrev}
          className="text-white hover:bg-white/10"
        >
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          Previous Page
        </Button>
        <span className="text-xs text-slate-300">
          {pageIndex} / {totalPages}
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={pageIndex >= totalPages}
          onClick={goNext}
          className="text-white hover:bg-white/10"
        >
          Next Page
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
