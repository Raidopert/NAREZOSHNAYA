"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clip,
  ClipMeta,
  ExportFormat,
  VoiceTrack,
  FORMAT_PRESETS,
  FormatPreset,
  FitMode,
  TransitionType,
  fitToCanvas,
  formatTime,
} from "@/lib/video-types";
import {
  TRANSITIONS,
  drawTransition,
  withClipTransform,
  effectiveDuration,
  timelineToSourceTime,
} from "@/lib/transitions";
import {
  loadVideoMetadata,
  generateThumbnail,
  generateStoryboard,
  loadAudioMetadata,
  exportVideo,
  convertToMp4,
  isMp4ExportSupported,
  computeTotalDuration,
  fileExtension,
  ExportProgress,
} from "@/lib/video-engine";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { FormatPicker } from "@/components/video-editor/format-picker";
import { ClipList } from "@/components/video-editor/clip-list";
import { VoicePanel } from "@/components/video-editor/voice-panel";
import { PreviewStage } from "@/components/video-editor/preview-stage";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Download,
  Loader2,
  RotateCcw,
  Scissors,
  Sparkles,
  Github,
  Info,
  FileVideo,
  Clock,
  X,
} from "lucide-react";

let idCounter = 0;
const nextId = () => `id-${Date.now()}-${++idCounter}`;

const FORMAT_STORAGE_KEY = "videomixer:format-id";
const EXPORT_FORMAT_KEY = "videomixer:export-format";
const PROJECT_KEY = "videomixer:project";

type SavedProject = {
  savedAt: number;
  formatId: string;
  exportFormat: ExportFormat;
  clips: ClipMeta[];
};

const loadStoredFormatId = (): string => {
  if (typeof window === "undefined") return "shorts-9-16";
  try {
    const stored = window.localStorage.getItem(FORMAT_STORAGE_KEY);
    if (stored && FORMAT_PRESETS.some((p) => p.id === stored)) {
      return stored;
    }
  } catch {
    /* ignore */
  }
  return "shorts-9-16";
};

const loadStoredExportFormat = (): ExportFormat => {
  if (typeof window === "undefined") return "webm";
  try {
    const stored = window.localStorage.getItem(EXPORT_FORMAT_KEY);
    if (stored === "mp4" || stored === "webm") return stored;
  } catch {
    /* ignore */
  }
  return "webm";
};

const loadSavedProject = (): SavedProject | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROJECT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedProject;
    if (
      parsed &&
      typeof parsed.savedAt === "number" &&
      Array.isArray(parsed.clips)
    ) {
      return parsed;
    }
  } catch {
    /* ignore */
  }
  return null;
};

const saveProject = (project: SavedProject) => {
  try {
    window.localStorage.setItem(PROJECT_KEY, JSON.stringify(project));
  } catch {
    /* ignore */
  }
};

const clearSavedProject = () => {
  try {
    window.localStorage.removeItem(PROJECT_KEY);
  } catch {
    /* ignore */
  }
};

export default function Home() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [voices, setVoices] = useState<VoiceTrack[]>([]);
  const [formatId, setFormatIdState] = useState<string>(loadStoredFormatId);
  const [exportFormat, setExportFormatState] = useState<ExportFormat>(
    loadStoredExportFormat
  );
  const [savedProject, setSavedProject] = useState<SavedProject | null>(null);
  const [timelineZoom, setTimelineZoom] = useState<number>(1);
  const mp4Supported = useMemo(() => isMp4ExportSupported(), []);

  const setFormatId = useCallback((id: string) => {
    setFormatIdState(id);
    try {
      window.localStorage.setItem(FORMAT_STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const setExportFormat = useCallback(
    (f: ExportFormat) => {
      setExportFormatState(f);
      try {
        window.localStorage.setItem(EXPORT_FORMAT_KEY, f);
      } catch {
        /* ignore */
      }
    },
    []
  );

  const format: FormatPreset =
    FORMAT_PRESETS.find((f) => f.id === formatId) ?? FORMAT_PRESETS[0];

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(
    null
  );
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportFileName, setExportFileName] = useState<string>("video.webm");
  const exportHandleRef = useRef<{ cancel: () => void } | null>(null);

  // Load any saved project on mount — used to offer restore
  useEffect(() => {
    setSavedProject(loadSavedProject());
  }, []);

  // Persist project metadata whenever clips/format change (debounced via rAF)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (clips.length === 0) {
      // Don't save an empty project over a previous one — but DO clear if user
      // explicitly removed everything.
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      const project: SavedProject = {
        savedAt: Date.now(),
        formatId,
        exportFormat,
        clips: clips.map<ClipMeta>((c) => ({
          name: c.name,
          duration: c.duration,
          width: c.width,
          height: c.height,
          muted: c.muted,
          volume: c.volume,
          fitMode: c.fitMode,
          trimStart: c.trimStart,
          trimEnd: c.trimEnd,
          rotation: c.rotation,
          flipH: c.flipH,
          flipV: c.flipV,
          speed: c.speed,
          effects: c.effects,
          transitionIn: c.transitionIn,
          transitionDuration: c.transitionDuration,
        })),
      };
      saveProject(project);
    }, 400);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [clips, formatId, exportFormat]);

  const totalDuration = useMemo(
    () => computeTotalDuration(clips, voices),
    [clips, voices]
  );

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const voiceAudioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const voiceTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isPlayingRef = useRef(false);
  const transitioningRef = useRef(false);
  const lastUiFlushRef = useRef(0);
  const activeClipIndexRef = useRef(0);

  const registerVideoEl = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
    if (el) {
      el.muted = false;
    }
  }, []);

  const registerCanvas = useCallback((el: HTMLCanvasElement | null) => {
    canvasRef.current = el;
  }, []);

  // ============ Clip handling ============
  const addFiles = useCallback(async (files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith("video/"));
    // Look up saved project to restore trim/volume/fit settings by file name.
    const saved = loadSavedProject();
    for (const file of arr) {
      const url = URL.createObjectURL(file);
      try {
        const meta = await loadVideoMetadata(url);
        const thumb = await generateThumbnail(url).catch(() => "");
        const storyboard = await generateStoryboard(url, 5).catch(() => []);
        const restored = saved?.clips.find((m) => m.name === file.name);
        const newClip: Clip = {
          id: nextId(),
          file,
          url,
          name: file.name,
          duration: meta.duration,
          width: meta.width,
          height: meta.height,
          thumbnail: thumb,
          storyboard,
          muted: restored?.muted ?? false,
          volume: restored?.volume ?? 1,
          fitMode: (restored?.fitMode as FitMode) ?? "cover",
          trimStart: restored?.trimStart ?? 0,
          trimEnd:
            restored?.trimEnd && restored.trimEnd <= meta.duration
              ? restored.trimEnd
              : meta.duration,
          rotation: restored?.rotation ?? 0,
          flipH: restored?.flipH ?? false,
          flipV: restored?.flipV ?? false,
          speed: restored?.speed ?? 1,
          effects: restored?.effects ?? { brightness: 1, contrast: 1, saturate: 1 },
          transitionIn: restored?.transitionIn ?? "none",
          transitionDuration: restored?.transitionDuration ?? 0.5,
        };
        setClips((prev) => [...prev, newClip]);
      } catch (err) {
        URL.revokeObjectURL(url);
        alert(`Не удалось загрузить ${file.name}`);
      }
    }
  }, []);

  const removeClip = useCallback((id: string) => {
    setClips((prev) => {
      const found = prev.find((c) => c.id === id);
      if (found) URL.revokeObjectURL(found.url);
      return prev.filter((c) => c.id !== id);
    });
  }, []);

  const moveClip = useCallback(
    (id: string, direction: "up" | "down") => {
      setClips((prev) => {
        const idx = prev.findIndex((c) => c.id === id);
        if (idx < 0) return prev;
        const target = direction === "up" ? idx - 1 : idx + 1;
        if (target < 0 || target >= prev.length) return prev;
        const copy = [...prev];
        const [item] = copy.splice(idx, 1);
        copy.splice(target, 0, item);
        return copy;
      });
    },
    []
  );

  // Drag-and-drop reorder directly in the timeline strip
  const reorderClips = useCallback(
    (fromIdx: number, toIdx: number) => {
      setClips((prev) => {
        if (
          fromIdx === toIdx ||
          fromIdx < 0 ||
          fromIdx >= prev.length ||
          toIdx < 0 ||
          toIdx >= prev.length
        ) {
          return prev;
        }
        const copy = [...prev];
        const [item] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, item);
        return copy;
      });
    },
    []
  );

  // Move a voiceover anchor to a new start time (used by timeline drag)
  const setVoiceStartTime = useCallback((id: string, startTime: number) => {
    setVoices((prev) =>
      prev.map((v) =>
        v.id === id
          ? { ...v, startTime: Math.max(0, Math.max(0, startTime)) }
          : v
      )
    );
  }, []);

  const changeClip = useCallback((id: string, patch: Partial<Clip>) => {
    setClips((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  }, []);

  // Split a clip at a timeline position into two clips, each with its own
  // trim range. The split time is given in *timeline* seconds (the playhead
  // position relative to the start of this clip).
  const splitClipAt = useCallback((id: string, timelinePosInClip: number) => {
    setClips((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      const c = prev[idx];
      const speed = c.speed || 1;
      // Convert timeline position to source time
      const srcTime = (c.trimStart || 0) + timelinePosInClip * speed;
      if (
        srcTime <= (c.trimStart || 0) + 0.1 ||
        srcTime >= (c.trimEnd || c.duration) - 0.1
      ) {
        return prev; // too close to either edge
      }
      const left: Clip = { ...c, trimEnd: srcTime, transitionIn: c.transitionIn };
      const right: Clip = {
        ...c,
        id: nextId(),
        trimStart: srcTime,
        // The right half starts with no transition (the cut IS the transition),
        // but user can re-enable in UI.
        transitionIn: "none",
      };
      const copy = [...prev];
      copy.splice(idx, 1, left, right);
      return copy;
    });
  }, []);

  // Duplicate a clip (same source file, same settings, inserted after)
  const duplicateClip = useCallback((id: string) => {
    setClips((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      const c = prev[idx];
      const clone: Clip = {
        ...c,
        id: nextId(),
        // First instance of a duplicated clip has no incoming transition
        transitionIn: "none",
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
  }, []);

  // Adjust trimStart or trimEnd by a delta (used by timeline trim handles).
  // deltaSeconds is relative to the current value.
  const changeClipTrim = useCallback(
    (id: string, edge: "start" | "end", deltaSeconds: number) => {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          const trimStart = c.trimStart || 0;
          const trimEnd = c.trimEnd || c.duration;
          if (edge === "start") {
            const newStart = Math.max(
              0,
              Math.min(trimEnd - 0.2, trimStart + deltaSeconds)
            );
            return { ...c, trimStart: newStart };
          } else {
            const newEnd = Math.max(
              trimStart + 0.2,
              Math.min(c.duration, trimEnd + deltaSeconds)
            );
            return { ...c, trimEnd: newEnd };
          }
        })
      );
    },
    []
  );

  // Duplicate a voice block (same audio, same settings, appended)
  const duplicateVoice = useCallback((id: string) => {
    setVoices((prev) => {
      const v = prev.find((x) => x.id === id);
      if (!v) return prev;
      const clone: VoiceTrack = {
        ...v,
        id: nextId(),
        // Place the clone right after the original ends
        startTime: v.startTime + v.duration,
      };
      return [...prev, clone];
    });
  }, []);

  // ============ Voiceover handling ============
  const addVoiceFile = useCallback(async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      const duration = await loadAudioMetadata(url);
      const newVoice: VoiceTrack = {
        id: nextId(),
        file,
        url,
        name: file.name,
        duration,
        kind: "uploaded",
        volume: 1,
        startTime: 0,
      };
      setVoices((prev) => [...prev, newVoice]);
    } catch {
      URL.revokeObjectURL(url);
      alert(`Не удалось загрузить ${file.name}`);
    }
  }, []);

  const addRecordedVoice = useCallback(
    (file: File, duration: number) => {
      const url = URL.createObjectURL(file);
      const newVoice: VoiceTrack = {
        id: nextId(),
        file,
        url,
        name: file.name,
        duration,
        kind: "recorded",
        volume: 1,
        startTime: 0,
      };
      setVoices((prev) => [...prev, newVoice]);
    },
    []
  );

  const removeVoice = useCallback((id: string) => {
    setVoices((prev) => {
      const found = prev.find((v) => v.id === id);
      if (found) URL.revokeObjectURL(found.url);
      return prev.filter((v) => v.id !== id);
    });
  }, []);

  const changeVoice = useCallback((id: string, patch: Partial<VoiceTrack>) => {
    setVoices((prev) =>
      prev.map((v) => (v.id === id ? { ...v, ...patch } : v))
    );
  }, []);

  // ============ Preview / playback ============
  const drawCurrentFrame = useCallback(() => {
    const v = videoElRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, c.width, c.height);
    const idx = activeClipIndexRef.current;
    const clip = clips[idx];
    if (!clip || v.readyState < 2 || v.videoWidth === 0) return;
    const { dx, dy, dw, dh } = fitToCanvas(
      v.videoWidth,
      v.videoHeight,
      c.width,
      c.height,
      clip.fitMode
    );
    withClipTransform(ctx, clip, c.width, c.height, () => {
      ctx.drawImage(v, dx, dy, dw, dh);
    });
  }, [clips]);

  const computeTimelineTime = useCallback(() => {
    const v = videoElRef.current;
    if (!v) return 0;
    const idx = activeClipIndexRef.current;
    let acc = 0;
    for (let i = 0; i < idx; i++) {
      acc += effectiveDuration(clips[i]);
    }
    const c = clips[idx];
    if (!c) return acc;
    const speed = c.speed || 1;
    return acc + Math.max(0, (v.currentTime - (c.trimStart || 0)) / speed);
  }, [clips]);

  const stopVoiceTimers = useCallback(() => {
    voiceTimersRef.current.forEach((t) => clearTimeout(t));
    voiceTimersRef.current = [];
    voiceAudioElsRef.current.forEach((a) => {
      try {
        a.pause();
      } catch {
        /* ignore */
      }
    });
  }, []);

  const scheduleVoices = useCallback(
    (fromTime: number) => {
      stopVoiceTimers();
      voices.forEach((v) => {
        let el = voiceAudioElsRef.current.get(v.id);
        if (!el) {
          el = new Audio(v.url);
          el.preload = "auto";
          voiceAudioElsRef.current.set(v.id, el);
        } else if (el.src !== v.url) {
          el.src = v.url;
        }
        if (!el) return;
        el.volume = v.volume;
        el.loop = false;
        const offset = fromTime - v.startTime;
        if (offset < 0) {
          const timer = setTimeout(() => {
            if (!isPlayingRef.current) return;
            el!.currentTime = 0;
            el!.play().catch(() => {});
          }, -offset * 1000);
          voiceTimersRef.current.push(timer);
        } else if (offset < v.duration) {
          try {
            el.currentTime = offset;
          } catch {
            /* ignore */
          }
          el.play().catch(() => {});
        }
      });
    },
    [voices, stopVoiceTimers]
  );

  const tick = useCallback(() => {
    if (!isPlayingRef.current) return;
    const v = videoElRef.current;
    if (!v) {
      rafRef.current = requestAnimationFrame(tick);
      return;
    }
    drawCurrentFrame();
    const idx = activeClipIndexRef.current;
    const clip = clips[idx];
    if (clip && !transitioningRef.current) {
      const trimEnd = clip.trimEnd || clip.duration;
      if (v.currentTime >= trimEnd - 0.05 || v.ended) {
        if (idx + 1 < clips.length) {
          const next = clips[idx + 1];
          activeClipIndexRef.current = idx + 1;
          transitioningRef.current = true;
          const onLoaded = () => {
            v.removeEventListener("loadeddata", onLoaded);
            v.removeEventListener("seeked", onSeeked);
            transitioningRef.current = false;
            try {
              v.currentTime = next.trimStart || 0;
            } catch {
              /* ignore */
            }
            v.play().catch(() => {});
          };
          const onSeeked = () => {
            v.removeEventListener("seeked", onSeeked);
            v.removeEventListener("loadeddata", onLoaded);
            transitioningRef.current = false;
            v.play().catch(() => {});
          };
          v.muted = next.muted;
          v.volume = next.volume;
          v.playbackRate = Math.max(0.1, Math.min(4, next.speed || 1));
          if (v.src !== next.url) {
            v.addEventListener("loadeddata", onLoaded);
            v.src = next.url;
            v.load();
          } else {
            v.addEventListener("seeked", onSeeked);
            try {
              v.currentTime = next.trimStart || 0;
            } catch {
              v.removeEventListener("seeked", onSeeked);
              transitioningRef.current = false;
              v.play().catch(() => {});
            }
          }
        } else {
          // End of timeline
          isPlayingRef.current = false;
          setIsPlaying(false);
          stopVoiceTimers();
          setCurrentTime(totalDuration);
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
          return;
        }
      }
    }
    const t = computeTimelineTime();
    const now = performance.now();
    if (now - lastUiFlushRef.current > 80) {
      setCurrentTime(t);
      lastUiFlushRef.current = now;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [
    clips,
    drawCurrentFrame,
    computeTimelineTime,
    totalDuration,
    stopVoiceTimers,
  ]);

  const play = useCallback(() => {
    if (clips.length === 0) return;
    const v = videoElRef.current;
    if (!v) return;

    // Determine starting point
    let startTime = currentTime;
    if (startTime >= totalDuration - 0.05) {
      startTime = 0;
      setCurrentTime(0);
    }

    // Find clip index + time within clip for startTime
    let acc = 0;
    let foundIndex = 0;
    let timeInClipTimeline = 0; // seconds within this clip's effective duration
    for (let i = 0; i < clips.length; i++) {
      const clipDur = effectiveDuration(clips[i]);
      if (startTime < acc + clipDur || i === clips.length - 1) {
        foundIndex = i;
        timeInClipTimeline = Math.max(0, startTime - acc);
        break;
      }
      acc += clipDur;
    }

    activeClipIndexRef.current = foundIndex;
    const clip = clips[foundIndex];
    const speed = clip.speed || 1;
    v.muted = clip.muted;
    v.volume = clip.volume;
    v.playbackRate = Math.max(0.1, Math.min(4, speed));

    // Convert timeline position within clip → source time
    const targetSrcTime = Math.min(
      Math.max((clip.trimStart || 0) + timeInClipTimeline * speed, clip.trimStart || 0),
      Math.max(0.05, (clip.trimEnd || clip.duration) - 0.05)
    );

    const startPlayback = () => {
      isPlayingRef.current = true;
      setIsPlaying(true);
      lastUiFlushRef.current = performance.now();
      scheduleVoices(startTime);
      v.play().catch(() => {
        // Autoplay block — try muted fallback for preview
        v.muted = true;
        v.play()
          .then(() => {
            const c = clips[activeClipIndexRef.current];
            if (c) v.muted = c.muted;
          })
          .catch(() => {
            isPlayingRef.current = false;
            setIsPlaying(false);
          });
      });
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };

    const onSeeked = () => {
      v.removeEventListener("seeked", onSeeked);
      v.removeEventListener("loadeddata", onLoaded);
      drawCurrentFrame();
      startPlayback();
    };
    const onLoaded = () => {
      v.removeEventListener("loadeddata", onLoaded);
      try {
        if (Math.abs(v.currentTime - targetSrcTime) > 0.05) {
          v.addEventListener("seeked", onSeeked);
          v.currentTime = targetSrcTime;
        } else {
          drawCurrentFrame();
          startPlayback();
        }
      } catch {
        drawCurrentFrame();
        startPlayback();
      }
    };

    if (v.src !== clip.url) {
      v.addEventListener("loadeddata", onLoaded);
      v.src = clip.url;
      v.load();
    } else {
      try {
        if (Math.abs(v.currentTime - targetSrcTime) > 0.05) {
          v.addEventListener("seeked", onSeeked);
          v.currentTime = targetSrcTime;
        } else {
          drawCurrentFrame();
          startPlayback();
        }
      } catch {
        drawCurrentFrame();
        startPlayback();
      }
    }
  }, [clips, currentTime, totalDuration, scheduleVoices, tick, drawCurrentFrame]);

  const pause = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    const v = videoElRef.current;
    if (v) v.pause();
    stopVoiceTimers();
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, [stopVoiceTimers]);

  const togglePlay = useCallback(() => {
    if (isPlayingRef.current) pause();
    else play();
  }, [play, pause]);

  const seek = useCallback(
    (time: number) => {
      const v = videoElRef.current;
      if (!v || clips.length === 0) return;
      const wasPlaying = isPlayingRef.current;
      if (wasPlaying) {
        isPlayingRef.current = false;
        v.pause();
        stopVoiceTimers();
      }
      let acc = 0;
      let foundIndex = -1;
      let timeInClipTimeline = 0;
      for (let i = 0; i < clips.length; i++) {
        const clipDur = effectiveDuration(clips[i]);
        if (time <= acc + clipDur || i === clips.length - 1) {
          foundIndex = i;
          timeInClipTimeline = Math.max(0, time - acc);
          break;
        }
        acc += clipDur;
      }
      if (foundIndex < 0) return;
      setCurrentTime(time);
      activeClipIndexRef.current = foundIndex;
      const clip = clips[foundIndex];
      const speed = clip.speed || 1;
      v.muted = clip.muted;
      v.volume = clip.volume;
      v.playbackRate = Math.max(0.1, Math.min(4, speed));

      const target = Math.min(
        Math.max((clip.trimStart || 0) + timeInClipTimeline * speed, clip.trimStart || 0),
        Math.max(0.05, (clip.trimEnd || clip.duration) - 0.05)
      );

      const onSeeked = () => {
        v.removeEventListener("seeked", onSeeked);
        v.removeEventListener("loadeddata", onLoaded);
        drawCurrentFrame();
        if (wasPlaying) {
          isPlayingRef.current = true;
          setIsPlaying(true);
          scheduleVoices(time);
          v.play().catch(() => {});
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      const onLoaded = () => {
        v.removeEventListener("loadeddata", onLoaded);
        try {
          if (Math.abs(v.currentTime - target) > 0.05) {
            v.addEventListener("seeked", onSeeked);
            v.currentTime = target;
          } else {
            drawCurrentFrame();
            if (wasPlaying) {
              isPlayingRef.current = true;
              setIsPlaying(true);
              scheduleVoices(time);
              v.play().catch(() => {});
              if (rafRef.current) cancelAnimationFrame(rafRef.current);
              rafRef.current = requestAnimationFrame(tick);
            }
          }
        } catch {
          drawCurrentFrame();
          if (wasPlaying) {
            isPlayingRef.current = true;
            setIsPlaying(true);
            scheduleVoices(time);
            v.play().catch(() => {});
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
            rafRef.current = requestAnimationFrame(tick);
          }
        }
      };

      if (v.src !== clip.url) {
        v.addEventListener("loadeddata", onLoaded);
        v.src = clip.url;
        v.load();
      } else {
        try {
          if (Math.abs(v.currentTime - target) > 0.05) {
            v.addEventListener("seeked", onSeeked);
            v.currentTime = target;
          } else {
            drawCurrentFrame();
            if (wasPlaying) {
              isPlayingRef.current = true;
              setIsPlaying(true);
              scheduleVoices(time);
              v.play().catch(() => {});
              if (rafRef.current) cancelAnimationFrame(rafRef.current);
              rafRef.current = requestAnimationFrame(tick);
            }
          }
        } catch {
          drawCurrentFrame();
          if (wasPlaying) {
            isPlayingRef.current = true;
            setIsPlaying(true);
            scheduleVoices(time);
            v.play().catch(() => {});
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
            rafRef.current = requestAnimationFrame(tick);
          }
        }
      }
    },
    [clips, drawCurrentFrame, scheduleVoices, stopVoiceTimers, tick]
  );

  const skipToStart = useCallback(() => seek(0), [seek]);
  const skipToEnd = useCallback(
    () => seek(totalDuration),
    [seek, totalDuration]
  );

  // Keep video element muted state in sync with the active clip when it changes via state
  useEffect(() => {
    const v = videoElRef.current;
    if (!v) return;
    const idx = activeClipIndexRef.current;
    const clip = clips[idx];
    if (clip) {
      v.muted = clip.muted;
      v.volume = clip.volume;
    }
  }, [clips]);

  // Redraw canvas when format changes (canvas dimensions change)
  useEffect(() => {
    drawCurrentFrame();
  }, [format, drawCurrentFrame]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      voiceTimersRef.current.forEach((t) => clearTimeout(t));
      voiceAudioElsRef.current.forEach((a) => {
        try {
          a.pause();
        } catch {
          /* ignore */
        }
      });
    };
  }, []);

  // ============ Export ============
  const startExport = useCallback(async () => {
    if (clips.length === 0) {
      alert("Добавьте хотя бы один клип");
      return;
    }
    if (isPlaying) pause();
    setExportUrl(null);
    setIsExporting(true);
    setExportProgress({ phase: "init", ratio: 0, message: "Подготовка…" });

    const handle = exportVideo(clips, voices, format, (p) => {
      // For MP4 export, the webm render is ~0..0.5 of the total progress.
      setExportProgress({
        phase: p.phase,
        ratio: exportFormat === "mp4" ? p.ratio * 0.5 : p.ratio,
        message: p.message,
      });
    });
    exportHandleRef.current = handle;

    try {
      let blob = await handle.done;
      let ext = fileExtension(blob.type);

      if (exportFormat === "mp4" && mp4Supported) {
        try {
          blob = await convertToMp4(blob, (p) => {
            setExportProgress({
              phase: "finalizing",
              ratio: 0.5 + p.ratio * 0.5,
              message: p.message,
            });
          });
          ext = "mp4";
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Ошибка конвертации";
          alert(
            `Не удалось сконвертировать в MP4: ${msg}\n\nСкачан WebM-вариант — он открывается в браузерах и VLC.`
          );
        }
      }

      const url = URL.createObjectURL(blob);
      const ts = new Date()
        .toISOString()
        .replace(/[:T]/g, "-")
        .slice(0, 16);
      setExportFileName(`videomixer-${ts}.${ext}`);
      setExportUrl(url);
      setExportProgress({ phase: "done", ratio: 1, message: "Готово" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ошибка экспорта";
      alert(`Не удалось экспортировать видео: ${msg}`);
    } finally {
      setIsExporting(false);
      exportHandleRef.current = null;
    }
  }, [clips, voices, format, isPlaying, pause, exportFormat, mp4Supported]);

  const cancelExport = useCallback(() => {
    exportHandleRef.current?.cancel();
    setIsExporting(false);
    setExportProgress(null);
  }, []);

  const resetAll = useCallback(() => {
    if (isPlaying) pause();
    clips.forEach((c) => URL.revokeObjectURL(c.url));
    voices.forEach((v) => URL.revokeObjectURL(v.url));
    if (exportUrl) URL.revokeObjectURL(exportUrl);
    setClips([]);
    setVoices([]);
    setCurrentTime(0);
    setExportUrl(null);
    setExportProgress(null);
    activeClipIndexRef.current = 0;
    clearSavedProject();
    setSavedProject(null);
  }, [clips, voices, isPlaying, pause, exportUrl]);

  const dismissSavedProject = useCallback(() => {
    clearSavedProject();
    setSavedProject(null);
  }, []);

  const restoreProject = useCallback(() => {
    if (!savedProject) return;
    setFormatId(savedProject.formatId);
    setExportFormat(savedProject.exportFormat);
    setSavedProject(null);
    // Clips themselves will be restored as user re-uploads files with matching names.
  }, [savedProject, setFormatId, setExportFormat]);

  // ============ Drag-and-drop on the whole page ============
  const [isDragOver, setIsDragOver] = useState(false);
  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const videoFiles = Array.from(e.dataTransfer.files).filter((f) =>
          f.type.startsWith("video/")
        );
        if (videoFiles.length > 0) addFiles(videoFiles);
      }
    },
    [addFiles]
  );

  return (
    <div
      className="min-h-screen flex flex-col bg-gradient-to-b from-background to-muted/30"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragOver(false);
      }}
      onDrop={onDrop}
    >
      {isDragOver && (
        <div className="fixed inset-0 z-50 pointer-events-none border-4 border-dashed border-primary m-4 rounded-xl flex items-center justify-center bg-primary/5">
          <p className="text-lg font-medium text-primary">
            Отпустите, чтобы добавить видео
          </p>
        </div>
      )}

      <header className="sticky top-0 z-30 backdrop-blur bg-background/80 border-b">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
              <Scissors className="size-4" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-base font-semibold tracking-tight">
                Видеомиксер
              </span>
              <span className="text-[11px] text-muted-foreground">
                Простой видеоредактор в браузере · бесплатно
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={exportFormat}
              onValueChange={(v) => setExportFormat(v as ExportFormat)}
              disabled={isExporting}
            >
              <SelectTrigger className="h-9 w-[120px] text-xs gap-1">
                <FileVideo className="size-3.5" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="webm">
                  <span className="flex flex-col">
                    <span>WebM</span>
                    <span className="text-[10px] text-muted-foreground">
                      быстрее, открывается в браузерах
                    </span>
                  </span>
                </SelectItem>
                <SelectItem value="mp4" disabled={!mp4Supported}>
                  <span className="flex flex-col">
                    <span>MP4 (H.264)</span>
                    <span className="text-[10px] text-muted-foreground">
                      дольше · для соцсетей и плееров
                    </span>
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="ghost"
              size="sm"
              onClick={resetAll}
              disabled={clips.length === 0 && voices.length === 0}
            >
              <RotateCcw className="size-4" />
              <span className="hidden sm:inline">Сбросить</span>
            </Button>
            <Button
              onClick={startExport}
              disabled={isExporting || clips.length === 0}
            >
              {isExporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              {isExporting ? "Экспорт…" : "Экспорт"}
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 flex flex-col gap-6">
        {/* Restore previous session banner */}
        {savedProject &&
          savedProject.clips.length > 0 &&
          clips.length === 0 && (
            <Card className="border-primary/40 bg-primary/5">
              <CardContent className="py-3 flex items-start gap-3">
                <Clock className="size-5 text-primary mt-0.5 shrink-0" />
                <div className="flex-1 flex flex-col gap-1 min-w-0">
                  <p className="text-sm font-medium">
                    Найден предыдущий проект
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {savedProject.clips.length} клип
                    {savedProject.clips.length === 1
                      ? ""
                      : savedProject.clips.length < 5
                      ? "а"
                      : "ов"}{" "}
                    от{" "}
                    {new Date(savedProject.savedAt).toLocaleString("ru-RU", {
                      day: "numeric",
                      month: "long",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    . Список:{" "}
                    {savedProject.clips
                      .slice(0, 3)
                      .map((c) => c.name)
                      .join(", ")}
                    {savedProject.clips.length > 3 && "…"}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Нажмите «Восстановить», чтобы применить формат и настройки
                    обрезки. Сами файлы нужно загрузить заново — браузер не
                    хранит их между сессиями.
                  </p>
                  <div className="flex gap-2 mt-2">
                    <Button size="sm" onClick={restoreProject}>
                      Восстановить настройки
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={dismissSavedProject}
                    >
                      <X className="size-3.5" />
                      Не сейчас
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

        {/* Intro / banner */}
        <Card className="bg-card/60 border-dashed">
          <CardContent className="py-4 flex items-start gap-3">
            <Info className="size-5 text-primary mt-0.5 shrink-0" />
            <p className="text-sm text-muted-foreground">
              Загрузите свои видеоклипы, выберите нужный формат — клипы
              автоматически подгонятся под размер. Добавьте озвучку с микрофона
              или из аудиофайла и нажмите «Экспорт». Всё происходит прямо
              в браузере: файлы никуда не загружаются, ничего не нужно
              устанавливать. <strong>Бесплатно.</strong>
            </p>
          </CardContent>
        </Card>

        {/* Format picker */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Формат видео</h2>
            <Badge variant="secondary">
              {format.width}×{format.height} · {format.aspect}
            </Badge>
          </div>
          <FormatPicker value={formatId} onChange={(p) => setFormatId(p.id)} />
        </section>

        {/* Main grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: clips */}
          <div className="lg:col-span-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  Видеоклипы
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ClipList
                  clips={clips}
                  onAddFiles={addFiles}
                  onRemove={removeClip}
                  onMove={moveClip}
                  onChange={changeClip}
                  onSplit={(id) => {
                    // Split at the current playhead position within this clip
                    const idx = clips.findIndex((c) => c.id === id);
                    if (idx < 0) return;
                    let acc = 0;
                    for (let i = 0; i < idx; i++) {
                      acc += effectiveDuration(clips[i]);
                    }
                    const timeInClip = Math.max(
                      0,
                      currentTime - acc
                    );
                    splitClipAt(id, timeInClip);
                  }}
                  onDuplicate={duplicateClip}
                />
              </CardContent>
            </Card>
          </div>

          {/* Center: preview */}
          <div className="lg:col-span-4">
            <Card className="h-full">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Предпросмотр</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-center">
                <PreviewStage
                  clips={clips}
                  voices={voices}
                  format={format}
                  isPlaying={isPlaying}
                  currentTime={currentTime}
                  totalDuration={totalDuration}
                  onTogglePlay={togglePlay}
                  onSeek={seek}
                  onPrev={skipToStart}
                  onNext={skipToEnd}
                  registerVideoEl={registerVideoEl}
                  registerCanvas={registerCanvas}
                />
              </CardContent>
            </Card>
          </div>

          {/* Right: voiceover */}
          <div className="lg:col-span-3">
            <Card className="h-full">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Озвучка</CardTitle>
              </CardHeader>
              <CardContent>
                <VoicePanel
                  voices={voices}
                  totalDuration={totalDuration}
                  onAddFile={addVoiceFile}
                  onAddRecorded={addRecordedVoice}
                  onRemove={removeVoice}
                  onChange={changeVoice}
                  onDuplicate={duplicateVoice}
                />
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Export progress */}
        {isExporting && exportProgress && (
          <Card className="border-primary/40">
            <CardContent className="py-4 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {exportProgress.message}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={cancelExport}
                  className="text-destructive hover:text-destructive"
                >
                  Отменить
                </Button>
              </div>
              <Progress value={exportProgress.ratio * 100} />
              <p className="text-[11px] text-muted-foreground">
                Не закрывайте вкладку во время экспорта. Длительность итогового
                ролика: {formatTime(totalDuration)}.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Result */}
        {exportUrl && !isExporting && (
          <Card className="border-primary/40 bg-primary/5">
            <CardContent className="py-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  <span className="text-sm font-medium">
                    Видео готово!
                  </span>
                </div>
                <a
                  href={exportUrl}
                  download={exportFileName}
                  className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <Download className="size-3.5" />
                  Скачать {exportFileName.endsWith(".webm") ? "WebM" : "MP4"}
                </a>
              </div>
              <video
                src={exportUrl}
                controls
                className="w-full max-h-[420px] rounded-lg bg-black"
              />
              <p className="text-[11px] text-muted-foreground">
                Файл: {exportFileName}. Если видео не открывается в некоторых
                плеерах, попробуйте VLC или браузер Chrome / Firefox.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Mini timeline */}
        {clips.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center justify-between">
                <span>Таймлайн</span>
                <span className="text-[11px] font-normal text-muted-foreground">
                  Всего: {formatTime(totalDuration)} · {clips.length} клип
                  {clips.length === 1 ? "" : clips.length < 5 ? "а" : "ов"}
                  {voices.length > 0
                    ? ` · ${voices.length} озвучка`
                    : ""}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <TimelineView
                clips={clips}
                voices={voices}
                currentTime={currentTime}
                totalDuration={totalDuration}
                zoom={timelineZoom}
                onZoomChange={setTimelineZoom}
                onSeek={seek}
                onReorderClips={reorderClips}
                onVoiceStartChange={setVoiceStartTime}
                onClipTrimChange={changeClipTrim}
              />
            </CardContent>
          </Card>
        )}

        {/* Tips */}
        <Card className="bg-muted/40 border-dashed">
          <CardContent className="py-4 flex flex-col gap-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Подсказки</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                Клипы подгоняются под выбранный формат. «Заполнить» обрежет
                края, «Вписать» оставит чёрные полосы.
              </li>
              <li>
                Раскройте «Обрезка» в карточке клипа или тяните за края клипа
                прямо в полосе таймлайна — два способа подрезать начало и
                конец. Раскадровка показывает, какие кадры останутся.
              </li>
              <li>
                Раскройте «Эффекты и переходы» — выбор из 29 переходов
                (затухание, сдвиг, растворение, вытеснение, диафрагма, zoom,
                spin, жалюзи, пикселизация…), цветокоррекция (яркость /
                контраст / насыщенность), поворот, зеркало, скорость 0.25×..3×.
              </li>
              <li>
                Кнопки «Разделить» и «Копия» режут клип в позиции предпросмотра
                или дублируют его.
              </li>
              <li>
                Перетаскивайте клипы прямо в полосе таймлайна, чтобы поменять
                их местами. Блоки озвучки там же перетаскиваются по оси
                времени.
              </li>
              <li>
                Несколько озвучек можно добавить как отдельные блоки — каждый
                со своим стартом, громкостью и кнопкой «Копия».
              </li>
              <li>
                Слайдер «Масштаб» над таймлайном увеличивает или уменьшает
                плитки клипов для точной обрезки или обзора всего ролика.
              </li>
              <li>
                Кнопка полного экрана в превью (или F11 в десктоп-приложении)
                разворачивает видео на весь экран. В Electron: Ctrl+Shift+Left
                / Right — половина экрана слева / справа (как Win+←/→ в Win 11).
              </li>
              <li>
                Перетаскивайте файлы прямо в окно — они добавятся в список
                автоматически.
              </li>
              <li>
                Озвучка играет поверх клипов. Если она длиннее клипов — итоговое
                видео продлится до её конца.
              </li>
              <li>
                Выбранный формат, формат экспорта (WebM/MP4) и настройки клипов
                (обрезка, громкость, порядок, эффекты, переходы) сохраняются в
                браузере. При следующем открытии появится подсказка
                «Восстановить проект».
              </li>
              <li>
                MP4-экспорт конвертирует WebM в H.264 + AAC через ffmpeg.wasm —
                первый запуск подгрузит ~30 МБ ядра, потом кешируется.
              </li>
            </ul>
          </CardContent>
        </Card>
      </main>

      <footer className="mt-auto border-t bg-background/80 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-4 text-[11px] text-muted-foreground flex items-center justify-between gap-2">
          <span>
            Сделано в браузере · файлы не покидают ваше устройство
          </span>
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Github className="size-3" />
            Открытый код
          </a>
        </div>
      </footer>
    </div>
  );
}

// ============ Timeline component ============
function TimelineView({
  clips,
  voices,
  currentTime,
  totalDuration,
  zoom,
  onZoomChange,
  onSeek,
  onReorderClips,
  onVoiceStartChange,
  onClipTrimChange,
}: {
  clips: Clip[];
  voices: VoiceTrack[];
  currentTime: number;
  totalDuration: number;
  zoom: number; // 1 = 100%, 2 = wider, 0.5 = narrower
  onZoomChange: (z: number) => void;
  onSeek: (t: number) => void;
  onReorderClips: (fromIdx: number, toIdx: number) => void;
  onVoiceStartChange: (id: string, startTime: number) => void;
  onClipTrimChange: (id: string, edge: "start" | "end", deltaSeconds: number) => void;
}) {
  const clipsTotal = clips.reduce(
    (acc, c) => acc + effectiveDuration(c),
    0
  );
  const timelineTotal = Math.max(totalDuration, clipsTotal);
  const handleBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    onSeek(Math.max(0, Math.min(1, ratio)) * timelineTotal);
  };
  const playheadPct =
    timelineTotal > 0 ? (currentTime / timelineTotal) * 100 : 0;

  // DnD state for clip reordering
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  // DnD state for voice anchors
  const voiceTrackRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const [dragVoiceId, setDragVoiceId] = useState<string | null>(null);

  // Trim-handle drag state: when user drags a clip's left/right edge,
  // we adjust trimStart/trimEnd. Pixels → seconds conversion uses the
  // timeline's visible width divided by clipsTotal.
  const startTrimDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    clip: Clip,
    edge: "start" | "end"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const track = timelineScrollRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const innerWidth = rect.width * zoom;
    const pxPerSec = innerWidth / Math.max(0.001, clipsTotal);
    const startX = e.clientX;
    const startTrim = clip.trimStart || 0;
    const startEnd = clip.trimEnd || clip.duration;
    const onMove = (ev: PointerEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (edge === "start") {
        const newStart = Math.max(
          0,
          Math.min(startEnd - 0.2, startTrim + deltaSec)
        );
        onClipTrimChange(clip.id, "start", newStart - startTrim);
      } else {
        const newEnd = Math.max(
          startTrim + 0.2,
          Math.min(clip.duration, startEnd + deltaSec)
        );
        onClipTrimChange(clip.id, "end", newEnd - startEnd);
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleClipDragStart = (i: number) => (
    e: React.DragEvent<HTMLDivElement>
  ) => {
    setDragFromIdx(i);
    e.dataTransfer.effectAllowed = "move";
    // Required for Firefox to start a drag
    e.dataTransfer.setData("text/plain", String(i));
  };

  const handleClipDragOver = (i: number) => (
    e: React.DragEvent<HTMLDivElement>
  ) => {
    if (dragFromIdx === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIdx !== i) setDragOverIdx(i);
  };

  const handleClipDragLeave = () => {
    setDragOverIdx(null);
  };

  const handleClipDrop = (i: number) => (
    e: React.DragEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    if (dragFromIdx !== null && dragFromIdx !== i) {
      onReorderClips(dragFromIdx, i);
    }
    setDragFromIdx(null);
    setDragOverIdx(null);
  };

  const handleClipDragEnd = () => {
    setDragFromIdx(null);
    setDragOverIdx(null);
  };

  const handleVoiceDragStart = (v: VoiceTrack) => (
    e: React.DragEvent<HTMLDivElement>
  ) => {
    setDragVoiceId(v.id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", v.id);
  };

  const handleVoiceTrackDragOver = (
    e: React.DragEvent<HTMLDivElement>
  ) => {
    if (!dragVoiceId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleVoiceTrackDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!dragVoiceId) return;
    e.preventDefault();
    const track = voiceTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    // Anchor center → timeline time
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const newStart = ratio * timelineTotal;
    onVoiceStartChange(dragVoiceId, newStart);
    setDragVoiceId(null);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Zoom slider */}
      <div className="flex items-center gap-3">
        <span className="text-[11px] text-muted-foreground">Масштаб</span>
        <input
          type="range"
          min={0.5}
          max={4}
          step={0.1}
          value={zoom}
          onChange={(e) => onZoomChange(parseFloat(e.target.value))}
          className="flex-1 max-w-[200px]"
          aria-label="Масштаб таймлайна"
        />
        <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
      </div>

      {/* Clips row with storyboard — draggable, scrollable when zoomed */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">
            Клипы (перетащите для перестановки, тяните за края для обрезки)
          </span>
          {dragFromIdx !== null && dragOverIdx !== null && (
            <span className="text-[11px] text-primary font-medium">
              {dragFromIdx + 1} → {dragOverIdx + 1}
            </span>
          )}
        </div>
        <div
          className="overflow-x-auto overflow-y-hidden rounded-md bg-muted ring-1 ring-border"
          ref={timelineScrollRef}
        >
          <div
            className="flex h-16 relative"
            style={{ width: `${zoom * 100}%`, minWidth: "100%" }}
          >
          {clips.map((c, i) => {
            const dur = effectiveDuration(c);
            const pct = (dur / clipsTotal) * 100;
            const trimStart = c.trimStart || 0;
            const trimEnd = c.trimEnd || c.duration;
            const framesInRange = c.storyboard.filter((_, idx) => {
              if (c.storyboard.length === 0) return false;
              const t =
                c.duration *
                (0.1 + (0.8 * idx) / Math.max(1, c.storyboard.length - 1));
              return t >= trimStart - 0.05 && t <= trimEnd + 0.05;
            });
            const frames = framesInRange.length > 0 ? framesInRange : c.storyboard;
            const isDragging = dragFromIdx === i;
            const isDragOver = dragOverIdx === i && dragFromIdx !== i;
            return (
              <div
                key={c.id}
                draggable
                onDragStart={handleClipDragStart(i)}
                onDragOver={handleClipDragOver(i)}
                onDragLeave={handleClipDragLeave}
                onDrop={handleClipDrop(i)}
                onDragEnd={handleClipDragEnd}
                onClick={() => {
                  // Click without drag — seek to the start of this clip
                  let acc = 0;
                  for (let j = 0; j < i; j++) {
                    acc += effectiveDuration(clips[j]);
                  }
                  onSeek(acc + 0.001);
                }}
                className={
                  "relative h-full border-r border-background last:border-r-0 overflow-hidden flex items-stretch group focus:outline-none focus:ring-2 focus:ring-primary transition-shadow " +
                  (isDragging
                    ? "opacity-50 ring-2 ring-primary"
                    : isDragOver
                    ? "ring-2 ring-primary/70 ring-inset"
                    : "cursor-grab active:cursor-grabbing")
                }
                style={{ width: `${pct}%`, minWidth: "24px" }}
                title={`${i + 1}. ${c.name} — ${formatTime(dur)}`}
              >
                {frames.length > 0 ? (
                  <div className="flex w-full h-full pointer-events-none">
                    {frames.map((src, fi) => (
                      <img
                        key={fi}
                        src={src}
                        alt=""
                        className="flex-1 h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                      />
                    ))}
                  </div>
                ) : c.thumbnail ? (
                  <img
                    src={c.thumbnail}
                    alt=""
                    className="absolute inset-0 size-full object-cover opacity-80 pointer-events-none"
                  />
                ) : null}
                <span className="absolute top-0.5 left-1 z-10 text-[10px] font-bold text-white bg-black/50 rounded px-1 leading-tight pointer-events-none">
                  {i + 1}
                </span>
                <span className="absolute bottom-0.5 right-1 z-10 text-[9px] font-mono text-white/90 bg-black/50 rounded px-1 leading-tight pointer-events-none">
                  {formatTime(dur)}
                </span>
                <span className="absolute top-0.5 right-1 z-10 text-[9px] text-white/60 bg-black/40 rounded px-1 leading-tight pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                  ⋮⋮
                </span>
                {/* Trim handles — drag to adjust trimStart / trimEnd */}
                <div
                  className="absolute top-0 bottom-0 left-0 w-1.5 bg-primary/80 cursor-ew-resize hover:bg-primary z-20"
                  title="Тяните для изменения начала"
                  onPointerDown={(e) => startTrimDrag(e, c, "start")}
                />
                <div
                  className="absolute top-0 bottom-0 right-0 w-1.5 bg-primary/80 cursor-ew-resize hover:bg-primary z-20"
                  title="Тяните для изменения конца"
                  onPointerDown={(e) => startTrimDrag(e, c, "end")}
                />
              </div>
            );
          })}
          </div>
        </div>
      </div>

      {/* Voiceover row with draggable anchors */}
      {voices.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">
            Озвучка (перетащите блок для сдвига старта)
          </span>
          <div
            ref={voiceTrackRef}
            className="relative h-8 w-full rounded-md bg-muted overflow-hidden ring-1 ring-border"
            onDragOver={handleVoiceTrackDragOver}
            onDrop={handleVoiceTrackDrop}
          >
            {/* Center time ruler (subtle) */}
            {[0.25, 0.5, 0.75].map((p) => (
              <div
                key={p}
                className="absolute top-0 bottom-0 w-px bg-border/70"
                style={{ left: `${p * 100}%` }}
                aria-hidden
              />
            ))}
            {voices.map((v) => {
              const leftPct =
                timelineTotal > 0 ? (v.startTime / timelineTotal) * 100 : 0;
              const widthPct =
                timelineTotal > 0 ? (v.duration / timelineTotal) * 100 : 0;
              const isDragging = dragVoiceId === v.id;
              return (
                <div
                  key={v.id}
                  draggable
                  onDragStart={handleVoiceDragStart(v)}
                  onDragEnd={() => setDragVoiceId(null)}
                  className={
                    "absolute top-0 bottom-0 bg-primary/80 border border-primary rounded-sm cursor-grab active:cursor-grabbing select-none " +
                    (isDragging ? "opacity-50 ring-2 ring-primary" : "hover:bg-primary")
                  }
                  style={{
                    left: `${leftPct}%`,
                    width: `${Math.max(1, widthPct)}%`,
                  }}
                  title={`${v.name} — старт ${formatTime(v.startTime)}, длит. ${formatTime(v.duration)} (перетащите для сдвига)`}
                >
                  {/* Drag handle on the left edge */}
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-primary-foreground/30 rounded-l-sm pointer-events-none" />
                  <span className="absolute inset-0 flex items-center pl-3 pr-1 text-[10px] text-primary-foreground truncate pointer-events-none">
                    {v.name}
                  </span>
                  <span className="absolute -top-4 left-0 text-[9px] font-mono text-primary pointer-events-none">
                    {formatTime(v.startTime)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Scrubber */}
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
          {formatTime(currentTime)}
        </span>
        <div
          className="relative flex-1 h-6 rounded-md bg-muted cursor-pointer"
          onClick={handleBarClick}
        >
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-primary"
            style={{ left: `${playheadPct}%` }}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 size-3 rounded-full bg-primary border-2 border-background shadow"
            style={{ left: `calc(${playheadPct}% - 6px)` }}
          />
        </div>
        <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
          {formatTime(timelineTotal)}
        </span>
      </div>
    </div>
  );
}
