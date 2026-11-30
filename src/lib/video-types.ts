export type FitMode = "cover" | "contain";

export type ExportFormat = "webm" | "mp4";

export type TransitionType =
  | "none"
  | "fade-black"
  | "fade-white"
  | "dissolve"
  | "dip-black"
  | "slide-left"
  | "slide-right"
  | "slide-up"
  | "slide-down"
  | "push-left"
  | "push-right"
  | "push-up"
  | "push-down"
  | "wipe-left"
  | "wipe-right"
  | "wipe-up"
  | "wipe-down"
  | "wipe-circle"
  | "wipe-diamond"
  | "iris-in"
  | "iris-out"
  | "zoom-in"
  | "zoom-out"
  | "spin"
  | "flip-h"
  | "flip-v"
  | "blinds-h"
  | "blinds-v"
  | "pixelate";

export type Rotation = 0 | 90 | 180 | 270;

export type ClipEffects = {
  brightness: number; // 1 = normal, 0.5 = darker, 1.5 = brighter
  contrast: number;   // 1 = normal
  saturate: number;   // 1 = normal, 0 = grayscale
};

export type Clip = {
  id: string;
  file: File;
  url: string;
  name: string;
  duration: number; // seconds, raw source duration
  width: number;
  height: number;
  thumbnail: string; // data URL
  storyboard: string[]; // data URLs, frames spread across the source
  muted: boolean;
  volume: number; // 0..1
  fitMode: FitMode;
  trimStart: number; // seconds into the source
  trimEnd: number; // seconds into the source (defaults to duration)
  // Visual transform & effects
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
  speed: number; // 0.5, 0.75, 1, 1.25, 1.5, 2
  effects: ClipEffects;
  // Transition INTO this clip (rendered against the previous clip's last frame)
  transitionIn: TransitionType;
  transitionDuration: number; // seconds
};

/**
 * Serializable clip metadata (no File, no object URLs).
 * Used for saving the project to localStorage. When files with
 * matching names are re-uploaded, these settings are reapplied.
 */
export type ClipMeta = {
  name: string;
  duration: number;
  width: number;
  height: number;
  muted: boolean;
  volume: number;
  fitMode: FitMode;
  trimStart: number;
  trimEnd: number;
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
  speed: number;
  effects: ClipEffects;
  transitionIn: TransitionType;
  transitionDuration: number;
};

export type VoiceTrack = {
  id: string;
  file: File;
  url: string;
  name: string;
  duration: number;
  kind: "recorded" | "uploaded";
  volume: number; // 0..1
  startTime: number; // seconds into the final timeline
};

export type FormatPreset = {
  id: string;
  label: string;
  aspect: string;
  width: number;
  height: number;
  hint: string;
};

export const FORMAT_PRESETS: FormatPreset[] = [
  {
    id: "youtube-16-9",
    label: "YouTube 16:9",
    aspect: "16:9",
    width: 1280,
    height: 720,
    hint: "Горизонтальное видео для YouTube, VK Видео, Rutube",
  },
  {
    id: "shorts-9-16",
    label: "Reels / TikTok 9:16",
    aspect: "9:16",
    width: 720,
    height: 1280,
    hint: "Вертикальное видео для Reels, TikTok, Shorts",
  },
  {
    id: "square-1-1",
    label: "Instagram 1:1",
    aspect: "1:1",
    width: 1080,
    height: 1080,
    hint: "Квадратное видео для ленты Instagram",
  },
  {
    id: "portrait-4-5",
    label: "Instagram 4:5",
    aspect: "4:5",
    width: 1080,
    height: 1350,
    hint: "Вертикальный пост для ленты Instagram",
  },
  {
    id: "twitter-16-9",
    label: "Twitter / X 16:9",
    aspect: "16:9",
    width: 1280,
    height: 720,
    hint: "Горизонтальное видео для X / Telegram",
  },
];

export const fitToCanvas = (
  sourceW: number,
  sourceH: number,
  canvasW: number,
  canvasH: number,
  mode: FitMode
): { dx: number; dy: number; dw: number; dh: number } => {
  const srcRatio = sourceW / sourceH;
  const dstRatio = canvasW / canvasH;
  let dw: number;
  let dh: number;
  if (mode === "cover") {
    if (srcRatio > dstRatio) {
      dh = canvasH;
      dw = dh * srcRatio;
    } else {
      dw = canvasW;
      dh = dw / srcRatio;
    }
  } else {
    if (srcRatio > dstRatio) {
      dw = canvasW;
      dh = dw / srcRatio;
    } else {
      dh = canvasH;
      dw = dh * srcRatio;
    }
  }
  const dx = (canvasW - dw) / 2;
  const dy = (canvasH - dh) / 2;
  return { dx, dy, dw, dh };
};

export const formatTime = (seconds: number): string => {
  if (!isFinite(seconds) || seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};
