'use client';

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
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

export interface DiaryFileItem {
  id: string;
  originalFilename: string;
}

type BuiltinTrackType =
  | 'synth-piano'
  | 'synth-warm'
  | 'synth-rain'
  | 'synth-waltz'
  | 'synth-musicbox';

interface TrackItem {
  id: string;
  name: string;
  type: BuiltinTrackType | 'custom';
  url?: string;
}

const BUILTIN_TRACKS: TrackItem[] = [
  { id: 'synth-piano', name: 'Soft Wedding Piano (Built-in)', type: 'synth-piano' },
  { id: 'synth-warm', name: 'Warm Nostalgic Chimes (Built-in)', type: 'synth-warm' },
  { id: 'synth-rain', name: 'Midnight Rain Piano (Built-in)', type: 'synth-rain' },
  { id: 'synth-waltz', name: 'Golden Sunset Waltz (Built-in)', type: 'synth-waltz' },
  { id: 'synth-musicbox', name: 'Music Box Memories (Built-in)', type: 'synth-musicbox' },
];

export function DiaryBookViewer({
  albumName,
  files,
  getImageUrl,
  leftActions,
  rightActions,
}: {
  albumName: string;
  files: DiaryFileItem[];
  getImageUrl: (fileId: string) => string;
  leftActions?: React.ReactNode;
  rightActions?: React.ReactNode;
}) {
  const [pageIndex, setPageIndex] = useState(0);
  const [flipping, setFlipping] = useState<'next' | 'prev' | null>(null);
  const [tracks, setTracks] = useState<TrackItem[]>(BUILTIN_TRACKS);
  const [selectedTrackId, setSelectedTrackId] = useState<string>('synth-piano');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const synthCtxRef = useRef<AudioContext | null>(null);
  const synthTimerRef = useRef<number | null>(null);
  const sfxCtxRef = useRef<AudioContext | null>(null);
  const dragStartXRef = useRef<number | null>(null);

  const spreads: Array<{ left: DiaryFileItem[]; right: DiaryFileItem[] }> = [];
  for (let i = 0; i < files.length; i += 6) {
    spreads.push({
      left: files.slice(i, i + 3),
      right: files.slice(i + 3, i + 6),
    });
  }
  const totalPages = spreads.length;

  const playPageFlipSound = useCallback(() => {
    if (isMuted) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      if (!sfxCtxRef.current || sfxCtxRef.current.state === 'closed') {
        sfxCtxRef.current = new AudioCtx();
      }
      const ctx = sfxCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const duration = 0.42;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const env = Math.sin((i / bufferSize) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(
        3200,
        ctx.currentTime + duration,
      );
      filter.Q.value = 1.1;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.28, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
    } catch {
      // Ignore
    }
  }, [isMuted]);

  const stopSynth = useCallback(() => {
    if (synthTimerRef.current !== null) {
      window.clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    if (synthCtxRef.current) {
      void synthCtxRef.current.close().catch(() => null);
      synthCtxRef.current = null;
    }
  }, []);

  const stopAllAudio = useCallback(() => {
    stopSynth();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, [stopSynth]);

  useEffect(() => {
    return () => {
      stopAllAudio();
      if (sfxCtxRef.current) {
        void sfxCtxRef.current.close().catch(() => null);
      }
    };
  }, [stopAllAudio]);

  const startSynth = useCallback(
    (mode: BuiltinTrackType) => {
      stopSynth();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      synthCtxRef.current = ctx;

      const melodyMap: Record<
        BuiltinTrackType,
        { notes: number[]; interval: number; wave: OscillatorType }
      > = {
        'synth-piano': {
          notes: [261.63, 329.63, 392.0, 493.88, 587.33, 493.88, 392.0, 329.63],
          interval: 920,
          wave: 'sine',
        },
        'synth-warm': {
          notes: [220.0, 277.18, 329.63, 440.0, 493.88, 440.0, 329.63, 277.18],
          interval: 980,
          wave: 'triangle',
        },
        'synth-rain': {
          notes: [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 233.08, 293.66],
          interval: 1050,
          wave: 'sine',
        },
        'synth-waltz': {
          notes: [196.0, 293.66, 392.0, 493.88, 392.0, 293.66, 220.0, 329.63, 440.0],
          interval: 780,
          wave: 'triangle',
        },
        'synth-musicbox': {
          notes: [349.23, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0],
          interval: 700,
          wave: 'sine',
        },
      };

      const preset = melodyMap[mode];
      let step = 0;
      const playNote = () => {
        if (!synthCtxRef.current || isMuted) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = preset.wave;
        osc.frequency.setValueAtTime(
          preset.notes[step % preset.notes.length]!,
          now,
        );
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.85);
        step += 1;
      };

      playNote();
      synthTimerRef.current = window.setInterval(playNote, preset.interval);
    },
    [isMuted, stopSynth],
  );

  const playSelectedTrack = useCallback(
    async (trackId: string) => {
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
      } else if (track.type !== 'custom') {
        startSynth(track.type);
        setIsPlaying(true);
      }
    },
    [tracks, isMuted, stopSynth, startSynth],
  );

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

  const goNext = useCallback(() => {
    if (pageIndex < totalPages && !flipping) {
      playPageFlipSound();
      setFlipping('next');
      setPageIndex((p) => p + 1);
      if (pageIndex === 0 && !isPlaying) {
        void playSelectedTrack(selectedTrackId);
      }
      window.setTimeout(() => setFlipping(null), 1100);
    }
  }, [
    pageIndex,
    totalPages,
    flipping,
    playPageFlipSound,
    isPlaying,
    playSelectedTrack,
    selectedTrackId,
  ]);

  const goPrev = useCallback(() => {
    if (pageIndex > 0 && !flipping) {
      playPageFlipSound();
      setFlipping('prev');
      setPageIndex((p) => p - 1);
      window.setTimeout(() => setFlipping(null), 1100);
    }
  }, [pageIndex, flipping, playPageFlipSound]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev]);

  return (
    <div className="min-h-dvh overflow-x-hidden bg-[radial-gradient(circle_at_top,#2a1f1d,#120e0d_70%)] text-stone-100">
      <header className="sticky top-0 z-20 border-b border-amber-200/10 bg-stone-950/75 px-3 py-2.5 backdrop-blur-md sm:px-4 sm:py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {leftActions}
            <div className="flex items-center gap-2">
              <BookOpen aria-hidden="true" className="h-4 w-4 text-amber-300" />
              <h1 className="font-serif text-base font-semibold text-amber-50 sm:text-lg">
                {albumName}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Music aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
            <select
              aria-label="Select background song"
              value={selectedTrackId}
              onChange={(e) => {
                setSelectedTrackId(e.target.value);
                if (isPlaying) void playSelectedTrack(e.target.value);
              }}
              className="max-w-44 rounded-lg border border-white/15 bg-stone-900 px-2.5 py-1.5 text-xs text-amber-50 focus:outline-none"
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
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300/25 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
            >
              <Plus aria-hidden="true" className="h-3 w-3" />
              Add Song
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause music' : 'Play music'}
              className="rounded-lg bg-amber-500/20 p-2 text-amber-300 hover:bg-amber-500/30"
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
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="rounded-lg p-2 text-stone-300 hover:bg-white/10"
            >
              {isMuted ? (
                <VolumeX aria-hidden="true" className="h-3.5 w-3.5" />
              ) : (
                <Volume2 aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </button>

            {rightActions}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col items-center justify-center px-3 py-5 sm:px-4 sm:py-12">
        {pageIndex === 0 ? (
          /* Realistic Leather-Bound Diary Front Cover */
          <div
            onClick={() => totalPages > 0 && goNext()}
            className="relative flex min-h-[460px] w-full max-w-[calc(100vw-1.5rem)] cursor-pointer flex-col items-center justify-center rounded-r-2xl rounded-l-md border-y-4 border-r-4 border-l-[12px] border-l-[#240b0f] border-amber-900/60 bg-gradient-to-br from-[#4a1c24] via-[#351319] to-[#1e0b0f] p-6 text-center shadow-[0_30px_80px_rgba(0,0,0,0.85),inset_0_0_45px_rgba(0,0,0,0.55)] transition-transform duration-300 hover:scale-[1.01] sm:min-h-[590px] sm:max-w-sm sm:border-l-[14px] sm:p-10"
          >
            {/* Stitched Spine Bands */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-6 -left-3 flex flex-col justify-between"
            >
              <span className="h-5 w-2.5 rounded-r-sm bg-amber-500/25" />
              <span className="h-5 w-2.5 rounded-r-sm bg-amber-500/25" />
              <span className="h-5 w-2.5 rounded-r-sm bg-amber-500/25" />
            </div>

            {/* Elastic Diary Closure Band on Right */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-5 w-3 border-x border-amber-300/15 bg-stone-950/65 shadow-inner"
            />

            {/* Hanging Bookmark Ribbon */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-7 left-1/2 h-9 w-2 -translate-x-1/2 rounded-b-full bg-rose-900 shadow-md"
            />

            {/* Gold foil embossed border */}
            <div className="pointer-events-none absolute inset-4 rounded-xl border border-amber-300/30" />

            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-amber-300/40 bg-amber-400/10">
              <BookOpen aria-hidden="true" className="h-7 w-7 text-amber-300" />
            </div>
            <p className="text-[11px] uppercase tracking-[0.35em] text-amber-200/80">
              ✨ Memory Diary ✨
            </p>
            <h2 className="mt-3 font-serif text-3xl font-bold tracking-wide text-amber-50">
              {albumName}
            </h2>
            <p className="mt-2 text-xs text-amber-200/70">
              {files.length} cherished moment{files.length === 1 ? '' : 's'}
            </p>
            {totalPages > 0 ? (
              <Button
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                className="mt-8 bg-amber-400 font-semibold text-stone-950 hover:bg-amber-300"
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
          /* Tall Traveler's Notebook Two-Page Scrapbook Spread */
          <div
            onPointerDown={(e) => {
              dragStartXRef.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (dragStartXRef.current === null) return;
              const dx = e.clientX - dragStartXRef.current;
              dragStartXRef.current = null;
              if (dx < -45) return goNext();
              if (dx > 45) return goPrev();
              if (Math.abs(dx) < 8) {
                const rect = e.currentTarget.getBoundingClientRect();
                if (e.clientX - rect.left > rect.width / 2) goNext();
                else goPrev();
              }
            }}
            title="Drag left/right or click left/right page to turn pages"
            className="diary-stage relative w-full max-w-4xl cursor-grab select-none rounded-2xl bg-[#241612] p-3 shadow-[0_30px_80px_rgba(0,0,0,0.85)] active:cursor-grabbing sm:p-4"
          >
            <div
              aria-hidden="true"
              className="absolute -left-3 top-1/2 hidden h-16 w-5 -translate-y-1/2 rounded-l-md border-2 border-zinc-400/80 bg-zinc-800 shadow-lg md:block"
            />
            <div
              aria-hidden="true"
              className="absolute -right-3 top-1/2 hidden h-16 w-5 -translate-y-1/2 rounded-r-md border-2 border-zinc-400/80 bg-zinc-800 shadow-lg md:block"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-6 left-1/2 h-8 w-1.5 -translate-x-1/2 rounded-b-full bg-rose-900 shadow-md"
            />

            <div
              className="relative grid min-h-[420px] gap-4 rounded-xl bg-[#f7efe2] p-3.5 text-stone-800 shadow-inner sm:min-h-[640px] sm:grid-cols-2 sm:gap-8 sm:p-8"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(transparent, transparent 27px, rgba(168, 142, 114, 0.14) 28px)',
              }}
            >
              {flipping === 'next' && (
                <div
                  aria-hidden="true"
                  className="diary-leaf-next pointer-events-none absolute inset-y-0 right-0 z-20 hidden w-1/2 rounded-r-xl border-l border-stone-300 bg-[#f7efe2] sm:block"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(transparent, transparent 27px, rgba(168, 142, 114, 0.14) 28px)',
                  }}
                />
              )}
              {flipping === 'prev' && (
                <div
                  aria-hidden="true"
                  className="diary-leaf-prev pointer-events-none absolute inset-y-0 left-0 z-20 hidden w-1/2 rounded-l-xl border-r border-stone-300 bg-[#f7efe2] sm:block"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(transparent, transparent 27px, rgba(168, 142, 114, 0.14) 28px)',
                  }}
                />
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-8 -translate-x-1/2 bg-gradient-to-r from-transparent via-stone-900/15 to-transparent sm:block"
              />

              {[
                spreads[pageIndex - 1]?.left ?? [],
                spreads[pageIndex - 1]?.right ?? [],
              ].map((pageFiles, colIdx) => (
                <div key={colIdx} className="flex flex-col justify-start gap-5">
                  {pageFiles.map((file, idx) => {
                    const usePin = (pageIndex + colIdx + idx) % 2 === 1;
                    const photoLeft = idx % 2 === 0;
                    const diaryEmojis = ['✨', '🌸', '🤍', '📸', '🌿', '🕊️'];
                    const accentEmoji =
                      diaryEmojis[(pageIndex + colIdx + idx) % diaryEmojis.length];
                    return (
                      <div
                        key={file.id}
                        className={`flex items-center gap-3 ${
                          photoLeft ? 'flex-row' : 'flex-row-reverse'
                        }`}
                      >
                        <figure
                          className={`relative w-[54%] shrink-0 rounded-sm bg-white p-1.5 pb-2.5 shadow-[0_6px_18px_rgba(45,30,15,0.22)] ring-1 ring-stone-300/70 transition-transform duration-300 hover:rotate-0 sm:w-[58%] sm:p-2 sm:pb-3 ${
                            photoLeft ? '-rotate-1' : 'rotate-1'
                          }`}
                        >
                          {usePin ? (
                            <span
                              aria-hidden="true"
                              className="absolute -top-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-full border border-amber-700 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 shadow-md"
                            />
                          ) : (
                            <>
                              <span
                                aria-hidden="true"
                                className="absolute -left-2 -top-1.5 h-3 w-9 -rotate-12 bg-amber-200/80 shadow-xs"
                              />
                              <span
                                aria-hidden="true"
                                className="absolute -right-2 -top-1.5 h-3 w-9 rotate-12 bg-amber-200/80 shadow-xs"
                              />
                            </>
                          )}
                          <div className="flex w-full items-center justify-center overflow-hidden bg-stone-50">
                            <img
                              src={getImageUrl(file.id)}
                              alt={file.originalFilename}
                              className="max-h-36 w-full object-contain sm:max-h-52"
                            />
                          </div>
                        </figure>

                        <div className="min-w-0 flex-1 px-2 text-center">
                          <span aria-hidden="true" className="text-base">
                            {accentEmoji}
                          </span>
                          <p className="mt-1 font-serif text-sm italic tracking-wide text-stone-700 sm:text-base">
                            {albumName}
                          </p>
                          <div
                            aria-hidden="true"
                            className="mx-auto mt-1.5 h-px w-10 bg-amber-700/30"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex items-center gap-2 rounded-full border border-white/10 bg-stone-900/90 px-3 py-2 shadow-xl sm:mt-8 sm:gap-4 sm:px-5 sm:py-2.5">
          <Button
            variant="ghost"
            size="sm"
            disabled={pageIndex === 0}
            onClick={goPrev}
            className="whitespace-nowrap text-amber-100 hover:bg-white/10"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
            Previous
          </Button>
          <span className="whitespace-nowrap text-xs font-medium text-amber-200/80">
            {pageIndex === 0 ? 'Cover' : `${pageIndex} / ${totalPages}`}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={pageIndex >= totalPages}
            onClick={goNext}
            className="whitespace-nowrap text-amber-100 hover:bg-white/10"
          >
            Next
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
      </main>
    </div>
  );
}
