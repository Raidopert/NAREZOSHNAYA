"use client";

import {
  Clip,
  VoiceTrack,
  FormatPreset,
  fitToCanvas,
} from "./video-types";
import { drawTransition, withClipTransform, effectiveDuration } from "./transitions";

export const loadVideoMetadata = (
  url: string
): Promise<{ duration: number; width: number; height: number }> =>
  new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.src = url;
    v.onloadedmetadata = () => {
      const duration = isFinite(v.duration) ? v.duration : 0;
      resolve({
        duration,
        width: v.videoWidth || 1280,
        height: v.videoHeight || 720,
      });
      v.src = "";
    };
    v.onerror = () => reject(new Error("Не удалось прочитать видео"));
  });

export const generateThumbnail = (
  url: string
): Promise<string> =>
  new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.crossOrigin = "anonymous";
    v.src = url;
    v.onloadeddata = () => {
      try {
        const seekTo = Math.min(0.5, (v.duration || 1) / 2);
        v.currentTime = seekTo;
      } catch {
        resolve("");
      }
    };
    v.onseeked = () => {
      try {
        const w = 160;
        const h = Math.round((v.videoHeight / v.videoWidth) * w) || 90;
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) {
          resolve("");
          return;
        }
        ctx.drawImage(v, 0, 0, w, h);
        resolve(c.toDataURL("image/jpeg", 0.6));
      } catch {
        resolve("");
      } finally {
        v.src = "";
      }
    };
    v.onerror = () => reject(new Error("Превью недоступно"));
  });

/**
 * Generate `count` thumbnails spread evenly across the source video.
 * The first frame is at ~10% of duration, the last at ~90%, so edges
 * are skipped (often black fades).
 */
export const generateStoryboard = (
  url: string,
  count = 5
): Promise<string[]> =>
  new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.crossOrigin = "anonymous";
    v.src = url;

    const results: string[] = new Array(count).fill("");
    let pending = count;
    let started = false;

    const captureCurrent = (index: number) => {
      try {
        const w = 80;
        const h = Math.round((v.videoHeight / v.videoWidth) * w) || 45;
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) {
          results[index] = "";
          pending--;
          if (pending === 0) finish();
          return;
        }
        ctx.drawImage(v, 0, 0, w, h);
        results[index] = c.toDataURL("image/jpeg", 0.5);
      } catch {
        results[index] = "";
      }
      pending--;
      if (pending === 0) finish();
    };

    const onSeeked = (index: number) => () => {
      v.removeEventListener("seeked", onSeeked(index));
      // Small delay to let the frame actually paint
      setTimeout(() => captureCurrent(index), 30);
    };

    const start = () => {
      if (started) return;
      started = true;
      const dur = v.duration;
      if (!isFinite(dur) || dur <= 0) {
        resolve([]);
        return;
      }
      for (let i = 0; i < count; i++) {
        const t = dur * (0.1 + (0.8 * i) / Math.max(1, count - 1));
        const idx = i;
        v.addEventListener("seeked", onSeeked(idx));
        try {
          v.currentTime = Math.min(Math.max(t, 0), dur - 0.05);
        } catch {
          v.removeEventListener("seeked", onSeeked(idx));
          pending--;
          if (pending === 0) finish();
        }
      }
    };

    const finish = () => {
      try {
        v.src = "";
      } catch {
        /* ignore */
      }
      resolve(results.filter(Boolean));
    };

    v.onloadeddata = () => start();
    v.onerror = () => resolve([]);
    // Safety timeout in case seeked events never fire
    setTimeout(() => {
      if (pending > 0) {
        finish();
      }
    }, 5000);
  });

export const loadAudioMetadata = (
  url: string
): Promise<number> =>
  new Promise((resolve, reject) => {
    const a = document.createElement("audio");
    a.preload = "metadata";
    a.src = url;
    a.onloadedmetadata = () => {
      const d = isFinite(a.duration) ? a.duration : 0;
      resolve(d);
      a.src = "";
    };
    a.onerror = () => reject(new Error("Не удалось прочитать аудио"));
  });

// ============ MP4 export via ffmpeg.wasm ============

const FFMPEG_CORE_BASE =
  "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd";

let ffmpegInstance: Promise<unknown> | null = null;

type FFmpegType = {
  load: (opts: {
    coreURL: string;
    wasmURL: string;
    classWorkerURL?: string;
  }) => Promise<boolean>;
  loaded: boolean;
  on: (
    event: string,
    cb: (e: { progress?: number; time?: number; message?: string; type?: string }) => void
  ) => void;
  off: (event: string, cb: (e: { progress?: number; time?: number; message?: string; type?: string }) => void) => void;
  writeFile: (name: string, data: Uint8Array) => Promise<boolean>;
  exec: (args: string[], timeout?: number) => Promise<number>;
  readFile: (name: string) => Promise<Uint8Array | File>;
  deleteFile: (name: string) => Promise<boolean>;
};

const getFFmpeg = async (): Promise<FFmpegType> => {
  if (!ffmpegInstance) {
    ffmpegInstance = (async () => {
      const { FFmpeg } = await import("@ffmpeg/ffmpeg");
      const { toBlobURL } = await import("@ffmpeg/util");
      const ff = new FFmpeg() as unknown as FFmpegType;
      // Use toBlobURL for the core and wasm — these need to be blob URLs so
      // the worker (which Next.js bundles as an ES module chunk) can fetch
      // them without CORS friction.
      const coreURL = await toBlobURL(
        `${FFMPEG_CORE_BASE}/ffmpeg-core.js`,
        "text/javascript"
      );
      const wasmURL = await toBlobURL(
        `${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`,
        "application/wasm"
      );
      await ff.load({
        coreURL,
        wasmURL,
      });
      return ff;
    })();
  }
  return (await ffmpegInstance) as FFmpegType;
};

export type ConvertProgress = {
  ratio: number; // 0..1
  message: string;
};

export const convertToMp4 = async (
  webmBlob: Blob,
  onProgress: (p: ConvertProgress) => void
): Promise<Blob> => {
  try {
    onProgress({ ratio: 0, message: "Загрузка ffmpeg.wasm…" });
    const ff = await getFFmpeg();

    onProgress({ ratio: 0.05, message: "Подготовка конвертации…" });
    const inputName = "input.webm";
    const outputName = "output.mp4";

    const inputBuf = new Uint8Array(await webmBlob.arrayBuffer());
    await ff.writeFile(inputName, inputBuf);

    const progressHandler = (e: { progress?: number; time?: number }) => {
      const ratio = Math.max(0, Math.min(1, e.progress || 0));
      onProgress({
        ratio: 0.1 + ratio * 0.85,
        message: `Конвертация в MP4… ${Math.round(ratio * 100)}%`,
      });
    };
    const logHandler = (e: { message?: string; type?: string }) => {
      if (typeof e.message === "string") {
        console.log("[ffmpeg]", e.type || "", e.message);
      }
    };
    ff.on("progress", progressHandler);
    ff.on("log", logHandler);

    let exitCode = 0;
    try {
      exitCode = await ff.exec([
        "-y",
        "-i",
        inputName,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "23",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        outputName,
      ]);
      if (exitCode !== 0) {
        throw new Error(
          `ffmpeg завершился с кодом ${exitCode}. См. консоль для деталей.`
        );
      }
    } finally {
      ff.off("progress", progressHandler);
      ff.off("log", logHandler);
    }

    onProgress({ ratio: 0.96, message: "Чтение результата…" });
    const output = await ff.readFile(outputName);
    const data =
      output instanceof Uint8Array
        ? output
        : new Uint8Array(await (output as File).arrayBuffer());

    try {
      await ff.deleteFile(inputName);
    } catch {
      /* ignore */
    }
    try {
      await ff.deleteFile(outputName);
    } catch {
      /* ignore */
    }

    onProgress({ ratio: 1, message: "MP4 готов" });
    return new Blob([data.buffer], { type: "video/mp4" });
  } catch (err) {
    // Normalize to Error so callers get a real message
    if (err instanceof Error) throw err;
    const msg =
      typeof err === "string"
        ? err
        : (err as { message?: string })?.message ||
          JSON.stringify(err) ||
          "неизвестная ошибка";
    console.error("[ffmpeg] non-Error throw:", err);
    throw new Error(msg);
  }
};

export const isMp4ExportSupported = (): boolean =>
  typeof window !== "undefined" &&
  typeof WebAssembly !== "undefined" &&
  typeof window.fetch !== "undefined";

export type ExportProgress = {
  phase: "init" | "rendering" | "finalizing" | "done";
  ratio: number; // 0..1
  message: string;
};

export type ExportHandle = {
  cancel: () => void;
  done: Promise<Blob>;
};

const pickMimeType = (): string => {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=h264,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c)) {
      return c;
    }
  }
  return "video/webm";
};

export const fileExtension = (mimeType: string): string => {
  if (mimeType.includes("mp4")) return "mp4";
  return "webm";
};

/**
 * Renders the final video entirely in the browser.
 * Uses canvas.captureStream for video and Web Audio API for mixing audio.
 */
export const exportVideo = (
  clips: Clip[],
  voices: VoiceTrack[],
  format: FormatPreset,
  onProgress: (p: ExportProgress) => void
): ExportHandle => {
  let cancelled = false;
  let cleanupFns: Array<() => void> = [];

  const done = new Promise<Blob>((resolve, reject) => {
    (async () => {
      try {
        if (clips.length === 0) {
          throw new Error("Добавьте хотя бы один клип");
        }
        onProgress({ phase: "init", ratio: 0, message: "Подготовка…" });

        const canvas = document.createElement("canvas");
        canvas.width = format.width;
        canvas.height = format.height;
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) throw new Error("Canvas недоступен");
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const fps = 30;
        const canvasStream = canvas.captureStream(fps);

        // Audio graph
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const audioCtx = new AudioCtx();
        const recordingDest = audioCtx.createMediaStreamDestination();

        // Single video element that swaps src between clips
        const videoEl = document.createElement("video");
        videoEl.muted = false;
        videoEl.playsInline = true;
        videoEl.crossOrigin = "anonymous";
        const videoGain = audioCtx.createGain();
        videoGain.gain.value = 1;
        // Some browsers require a user gesture to start AudioContext,
        // but MediaRecorder export typically proceeds because we call resume().
        if (audioCtx.state === "suspended") {
          try {
            await audioCtx.resume();
          } catch {
            /* ignore */
          }
        }

        let videoSourceNode: MediaElementAudioSourceNode | null = null;
        try {
          videoSourceNode = audioCtx.createMediaElementSource(videoEl);
        } catch {
          // Already attached before — should not happen here.
        }
        if (videoSourceNode) {
          videoSourceNode.connect(videoGain);
        }
        videoGain.connect(recordingDest);

        // Voiceover audio elements
        const voiceNodes: {
          el: HTMLAudioElement;
          gain: GainNode;
          track: VoiceTrack;
        }[] = [];
        for (const track of voices) {
          const a = document.createElement("audio");
          a.src = track.url;
          a.crossOrigin = "anonymous";
          a.preload = "auto";
          await new Promise<void>((res) => {
            a.onloadeddata = () => res();
            a.onerror = () => res();
            // Fallback in case onloadeddata doesn't fire
            setTimeout(() => res(), 1500);
          });
          const gain = audioCtx.createGain();
          gain.gain.value = track.volume;
          try {
            const src = audioCtx.createMediaElementSource(a);
            src.connect(gain);
          } catch {
            /* ignore */
          }
          gain.connect(recordingDest);
          voiceNodes.push({ el: a, gain, track });
        }

        const audioTracks = recordingDest.stream.getAudioTracks();
        const combinedStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...audioTracks,
        ]);

        const mimeType = pickMimeType();
        const recorder = new MediaRecorder(combinedStream, {
          mimeType,
          videoBitsPerSecond: 6_000_000,
          audioBitsPerSecond: 128_000,
        });
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };

        const totalDuration = computeTotalDuration(clips, voices);
        let elapsed = 0;

        cleanupFns.push(() => {
          try {
            if (recorder.state !== "inactive") recorder.stop();
          } catch {
            /* ignore */
          }
          try {
            canvasStream.getTracks().forEach((t) => t.stop());
          } catch {
            /* ignore */
          }
          try {
            recordingDest.stream.getTracks().forEach((t) => t.stop());
          } catch {
            /* ignore */
          }
          try {
            videoEl.pause();
            videoEl.src = "";
          } catch {
            /* ignore */
          }
          voiceNodes.forEach(({ el }) => {
            try {
              el.pause();
              el.src = "";
            } catch {
              /* ignore */
            }
          });
          try {
            audioCtx.close();
          } catch {
            /* ignore */
          }
        });

        const stopAll = () => {
          if (recorder.state !== "inactive") recorder.stop();
        };

        const recorderStopped = new Promise<Blob>((res) => {
          recorder.onstop = () => {
            const blob = new Blob(chunks, { type: mimeType });
            res(blob);
          };
        });

        recorder.start(100);

        // Start voiceover playback: each voice starts at its timeline start time.
        for (const { el, track } of voiceNodes) {
          try {
            el.currentTime = 0;
          } catch {
            /* ignore */
          }
        }
        // Schedule voiceover starts using setTimeout based on track.startTime.
        const voiceTimers: ReturnType<typeof setTimeout>[] = [];
        voiceNodes.forEach(({ el, track }) => {
          if (track.startTime > 0) {
            const t = setTimeout(() => {
              if (cancelled) return;
              el.play().catch(() => {});
            }, track.startTime * 1000);
            voiceTimers.push(t);
          } else {
            el.play().catch(() => {});
          }
        });

        // Draw loop (best-effort rAF) with effects + transitions
        let drawRaf: number | null = null;
        // Offscreen canvases: previous clip's last frame (with effects) and
        // current frame (with effects) for transitions.
        const prevFrameCanvas = document.createElement("canvas");
        prevFrameCanvas.width = canvas.width;
        prevFrameCanvas.height = canvas.height;
        const prevFrameCtx = prevFrameCanvas.getContext("2d");
        const currentFrameCanvas = document.createElement("canvas");
        currentFrameCanvas.width = canvas.width;
        currentFrameCanvas.height = canvas.height;
        const currentFrameCtx = currentFrameCanvas.getContext("2d");
        let prevFrameCaptured = false;

        // Render the active clip's current video frame onto a destination context
        // with all effects/transforms applied.
        const renderClipFrame = (
          destCtx: CanvasRenderingContext2D,
          clip: Clip,
          source: HTMLVideoElement
        ) => {
          destCtx.fillStyle = "#000";
          destCtx.fillRect(0, 0, canvas.width, canvas.height);
          if (source.readyState < 2 || source.videoWidth === 0) return;
          const { dx, dy, dw, dh } = fitToCanvas(
            source.videoWidth,
            source.videoHeight,
            canvas.width,
            canvas.height,
            clip.fitMode
          );
          withClipTransform(destCtx, clip, canvas.width, canvas.height, () => {
            destCtx.drawImage(source, dx, dy, dw, dh);
          });
        };

        const drawFrame = () => {
          if (cancelled) return;
          const clip = currentClip;
          if (!clip) {
            drawRaf = requestAnimationFrame(drawFrame);
            return;
          }
          // Time within the clip (source-time minus trimStart, but not yet
          // divided by speed — we compare against source-time of trimStart +
          // transitionDuration * speed).
          const trimStart = clip.trimStart || 0;
          const sourceTimeInClip = videoEl.currentTime - trimStart;
          const inTransition =
            currentClipIndex > 0 &&
            clip.transitionIn !== "none" &&
            clip.transitionDuration > 0 &&
            sourceTimeInClip >= 0 &&
            sourceTimeInClip < clip.transitionDuration * (clip.speed || 1) &&
            prevFrameCaptured &&
            prevFrameCtx &&
            currentFrameCtx;

          if (inTransition) {
            // Capture current frame (with effects) into currentFrameCanvas
            renderClipFrame(currentFrameCtx!, clip, videoEl);
            const progress = Math.max(
              0,
              Math.min(1, sourceTimeInClip / (clip.transitionDuration * (clip.speed || 1)))
            );
            ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            drawTransition(
              ctx,
              prevFrameCanvas,
              currentFrameCanvas,
              progress,
              clip.transitionIn,
              canvas.width,
              canvas.height
            );
          } else {
            renderClipFrame(ctx, clip, videoEl);
          }
          drawRaf = requestAnimationFrame(drawFrame);
        };

        let currentClip: Clip = clips[0];
        let currentClipIndex = 0;
        drawRaf = requestAnimationFrame(drawFrame);

        // Capture the last frame of the current clip into prevFrameCanvas
        // for use as the "A" side of the next clip's transition.
        const capturePrevFrame = (clip: Clip) => {
          if (!prevFrameCtx) return;
          try {
            renderClipFrame(prevFrameCtx, clip, videoEl);
            prevFrameCaptured = true;
          } catch {
            /* ignore */
          }
        };

        // Play clips sequentially
        const playClip = (index: number): Promise<void> => {
          return new Promise<void>((res) => {
            if (cancelled || index >= clips.length) {
              res();
              return;
            }
            const clip = clips[index];
            currentClip = clip;
            currentClipIndex = index;
            videoEl.src = clip.url;
            videoEl.muted = false;
            videoEl.playbackRate = Math.max(0.1, Math.min(4, clip.speed || 1));
            // Set volume via gain node (muting the element would block routing)
            videoGain.gain.value = clip.muted ? 0 : clip.volume;

            const onReady = () => {
              videoEl.removeEventListener("loadeddata", onReady);
              try {
                videoEl.currentTime = clip.trimStart || 0;
              } catch {
                /* ignore */
              }
            };
            videoEl.addEventListener("loadeddata", onReady);

            const onEnded = () => {
              videoEl.removeEventListener("ended", onEnded);
              videoEl.removeEventListener("error", onEnded);
              // Capture last frame for next clip's transition
              capturePrevFrame(clip);
              elapsed += effectiveDuration(clip);
              onProgress({
                phase: "rendering",
                ratio: Math.min(0.99, elapsed / Math.max(totalDuration, 0.001)),
                message: `Рендеринг ${index + 1}/${clips.length}`,
              });
              res();
            };
            videoEl.addEventListener("ended", onEnded);
            videoEl.addEventListener("error", onEnded);

            videoEl.play().catch(() => {
              // Autoplay issues — try muted, then unmute via gain
              videoEl.muted = true;
              videoGain.gain.value = clip.muted ? 0 : clip.volume;
              videoEl.play().catch(() => {
                onEnded();
              });
            });
          });
        };

        // First clip has no incoming transition; reset prevFrameCaptured
        prevFrameCaptured = false;

        for (let i = 0; i < clips.length; i++) {
          if (cancelled) break;
          await playClip(i);
        }

        // Allow trailing voiceover audio to finish
        const trailingMs = Math.max(
          0,
          (totalDuration - elapsed) * 1000
        );
        if (trailingMs > 50 && !cancelled) {
          await new Promise<void>((res) =>
            setTimeout(res, Math.min(trailingMs, 4000))
          );
        }

        if (drawRaf !== null) cancelAnimationFrame(drawRaf);
        voiceTimers.forEach((t) => clearTimeout(t));

        onProgress({
          phase: "finalizing",
          ratio: 0.99,
          message: "Финализация файла…",
        });
        stopAll();

        const blob = await recorderStopped;
        if (cancelled) {
          reject(new Error("Отменено"));
          return;
        }
        onProgress({ phase: "done", ratio: 1, message: "Готово" });
        resolve(blob);
      } catch (err) {
        reject(err);
      }
    })();
  });

  return {
    cancel: () => {
      cancelled = true;
      cleanupFns.forEach((fn) => fn());
    },
    done,
  };
};

export const computeTotalDuration = (
  clips: Clip[],
  voices: VoiceTrack[]
): number => {
  const clipsTotal = clips.reduce(
    (acc, c) => acc + effectiveDuration(c),
    0
  );
  const voiceMax = voices.reduce(
    (acc, v) => Math.max(acc, v.startTime + v.duration),
    0
  );
  return Math.max(clipsTotal, voiceMax);
};
