import { TransitionType, Rotation, ClipEffects, Clip } from "./video-types";

export type TransitionMeta = {
  id: TransitionType;
  label: string;
  description: string;
  // small SVG path or emoji used as a thumbnail
  glyph: string;
};

export const TRANSITIONS: TransitionMeta[] = [
  { id: "none", label: "Нет", description: "Моментальное переключение", glyph: "│" },
  { id: "dissolve", label: "Растворение", description: "Плавное перекрёстное смешивание", glyph: "◐" },
  { id: "fade-black", label: "Затухание в чёрный", description: "Fade through black", glyph: "■" },
  { id: "fade-white", label: "Затухание в белый", description: "Fade through white", glyph: "□" },
  { id: "dip-black", label: "Dip to black", description: "Короткая пауза в чёрном", glyph: "▣" },
  { id: "slide-left", label: "Сдвиг влево", description: "Новый клип выезжает справа", glyph: "←" },
  { id: "slide-right", label: "Сдвиг вправо", description: "Новый клип выезжает слева", glyph: "→" },
  { id: "slide-up", label: "Сдвиг вверх", description: "Новый клип выезжает снизу", glyph: "↑" },
  { id: "slide-down", label: "Сдвиг вниз", description: "Новый клип выезжает сверху", glyph: "↓" },
  { id: "push-left", label: "Вытеснение влево", description: "Старый уходит, новый выталкивает", glyph: "⇐" },
  { id: "push-right", label: "Вытеснение вправо", description: "Старый уходит, новый выталкивает", glyph: "⇒" },
  { id: "push-up", label: "Вытеснение вверх", description: "Push up", glyph: "⇑" },
  { id: "push-down", label: "Вытеснение вниз", description: "Push down", glyph: "⇓" },
  { id: "wipe-left", label: "Wipe влево", description: "Reveal слева направо", glyph: "◧" },
  { id: "wipe-right", label: "Wipe вправо", description: "Reveal справа налево", glyph: "◨" },
  { id: "wipe-up", label: "Wipe вверх", description: "Reveal снизу вверх", glyph: "⬓" },
  { id: "wipe-down", label: "Wipe вниз", description: "Reveal сверху вниз", glyph: "⬒" },
  { id: "wipe-circle", label: "Wipe круг", description: "Reveal кругом из центра", glyph: "◉" },
  { id: "wipe-diamond", label: "Wipe ромб", description: "Reveal ромбом из центра", glyph: "◆" },
  { id: "iris-in", label: "Диафрагма открытие", description: "Iris in", glyph: "◎" },
  { id: "iris-out", label: "Диафрагма закрытие", description: "Iris out", glyph: "●" },
  { id: "zoom-in", label: "Zoom в", description: "Новый клип увеличивается из центра", glyph: "⊕" },
  { id: "zoom-out", label: "Zoom из", description: "Новый клип уменьшается", glyph: "⊖" },
  { id: "spin", label: "Вращение", description: "Spin transition", glyph: "↻" },
  { id: "flip-h", label: "Переворот H", description: "Flip horizontal", glyph: "⇋" },
  { id: "flip-v", label: "Переворот V", description: "Flip vertical", glyph: "⇵" },
  { id: "blinds-h", label: "Жалюзи H", description: "Horizontal blinds", glyph: "☰" },
  { id: "blinds-v", label: "Жалюзи V", description: "Vertical blinds", glyph: "🖉" },
  { id: "pixelate", label: "Пикселизация", description: "Pixel dissolve", glyph: "▦" },
];

const ease = (t: number) => t * t * (3 - 2 * t); // smoothstep

/**
 * Draw a transition between two frames onto ctx.
 * t: 0 → only frameA visible, 1 → only frameB visible.
 * frameA/frameB are CanvasImageSource (HTMLVideoElement, HTMLImageElement, etc.)
 */
export const drawTransition = (
  ctx: CanvasRenderingContext2D,
  frameA: CanvasImageSource | null,
  frameB: CanvasImageSource | null,
  t: number,
  type: TransitionType,
  w: number,
  h: number
) => {
  const p = Math.max(0, Math.min(1, t));
  const e = ease(p);

  // Helper to safely draw a frame (handle null)
  const drawA = (alpha = 1) => {
    if (!frameA) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(frameA, 0, 0, w, h);
    ctx.globalAlpha = 1;
  };
  const drawB = (alpha = 1) => {
    if (!frameB) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(frameB, 0, 0, w, h);
    ctx.globalAlpha = 1;
  };

  switch (type) {
    case "none":
      drawB(1);
      return;
    case "dissolve":
      drawA(1 - p);
      drawB(p);
      return;
    case "fade-black":
      drawA(1 - p * 2);
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, p * 2) * Math.min(1, (1 - p) * 2)})`;
      ctx.fillRect(0, 0, w, h);
      drawB(Math.max(0, p * 2 - 1));
      return;
    case "fade-white":
      drawA(1 - p * 2);
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, p * 2) * Math.min(1, (1 - p) * 2)})`;
      ctx.fillRect(0, 0, w, h);
      drawB(Math.max(0, p * 2 - 1));
      return;
    case "dip-black":
      drawA(1 - p * 2);
      ctx.fillStyle = "#000";
      // Hold black in the middle
      const blackAlpha = p < 0.5 ? p * 2 : (1 - p) * 2;
      ctx.globalAlpha = blackAlpha;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      drawB(Math.max(0, p * 2 - 1));
      return;
    case "slide-left":
      // B slides in from the right edge, A stays
      drawA(1);
      ctx.drawImage(frameB as CanvasImageSource, w * (1 - p), 0, w, h);
      return;
    case "slide-right":
      drawA(1);
      ctx.drawImage(frameB as CanvasImageSource, -w * (1 - p), 0, w, h);
      return;
    case "slide-up":
      drawA(1);
      ctx.drawImage(frameB as CanvasImageSource, 0, h * (1 - p), w, h);
      return;
    case "slide-down":
      drawA(1);
      ctx.drawImage(frameB as CanvasImageSource, 0, -h * (1 - p), w, h);
      return;
    case "push-left":
      // Both move left together
      ctx.drawImage(frameA as CanvasImageSource, -w * p, 0, w, h);
      ctx.drawImage(frameB as CanvasImageSource, w * (1 - p), 0, w, h);
      return;
    case "push-right":
      ctx.drawImage(frameA as CanvasImageSource, w * p, 0, w, h);
      ctx.drawImage(frameB as CanvasImageSource, -w * (1 - p), 0, w, h);
      return;
    case "push-up":
      ctx.drawImage(frameA as CanvasImageSource, 0, -h * p, w, h);
      ctx.drawImage(frameB as CanvasImageSource, 0, h * (1 - p), w, h);
      return;
    case "push-down":
      ctx.drawImage(frameA as CanvasImageSource, 0, h * p, w, h);
      ctx.drawImage(frameB as CanvasImageSource, 0, -h * (1 - p), w, h);
      return;
    case "wipe-left":
      drawA(1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w * e, h);
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    case "wipe-right":
      drawA(1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(w * (1 - e), 0, w * e, h);
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    case "wipe-up":
      drawA(1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h * e);
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    case "wipe-down":
      drawA(1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, h * (1 - e), w, h * e);
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    case "wipe-circle": {
      drawA(1);
      const r = Math.hypot(w, h) / 2 * e;
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    }
    case "wipe-diamond": {
      drawA(1);
      const r = (Math.hypot(w, h) / 2) * e;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2 - r);
      ctx.lineTo(w / 2 + r, h / 2);
      ctx.lineTo(w / 2, h / 2 + r);
      ctx.lineTo(w / 2 - r, h / 2);
      ctx.closePath();
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    }
    case "iris-in": {
      // Black screen, B revealed through shrinking circle... actually iris-IN means circle grows
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      const r = (Math.hypot(w, h) / 2) * e;
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    }
    case "iris-out": {
      // B fills screen, A revealed through shrinking circle (or vice versa)
      drawB(1);
      const r = (Math.hypot(w, h) / 2) * (1 - e);
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.clip();
      drawA(1);
      ctx.restore();
      return;
    }
    case "zoom-in":
      drawA(1 - p);
      ctx.save();
      const ziScale = 0.5 + 0.5 * e;
      const ziW = w * ziScale;
      const ziH = h * ziScale;
      ctx.drawImage(
        frameB as CanvasImageSource,
        (w - ziW) / 2,
        (h - ziH) / 2,
        ziW,
        ziH
      );
      ctx.restore();
      return;
    case "zoom-out":
      drawA(1);
      ctx.save();
      const zoScale = 1 + e;
      const zoW = w * zoScale;
      const zoH = h * zoScale;
      ctx.globalAlpha = p;
      ctx.drawImage(
        frameB as CanvasImageSource,
        (w - zoW) / 2,
        (h - zoH) / 2,
        zoW,
        zoH
      );
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    case "spin":
      drawA(1 - p);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(p * Math.PI * 2);
      ctx.scale(e, e);
      ctx.drawImage(
        frameB as CanvasImageSource,
        -w / 2,
        -h / 2,
        w,
        h
      );
      ctx.restore();
      return;
    case "flip-h":
      drawA(1 - p);
      ctx.save();
      ctx.translate(w / 2, 0);
      ctx.scale(p, 1);
      ctx.drawImage(frameB as CanvasImageSource, -w / 2, 0, w, h);
      ctx.restore();
      return;
    case "flip-v":
      drawA(1 - p);
      ctx.save();
      ctx.translate(0, h / 2);
      ctx.scale(1, p);
      ctx.drawImage(frameB as CanvasImageSource, 0, -h / 2, w, h);
      ctx.restore();
      return;
    case "blinds-h": {
      drawA(1);
      const strips = 6;
      const stripH = h / strips;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < strips; i++) {
        const stripP = Math.max(0, Math.min(1, p * 2 - i * 0.1));
        ctx.rect(0, i * stripH, w, stripH * stripP);
      }
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    }
    case "blinds-v": {
      drawA(1);
      const strips = 6;
      const stripW = w / strips;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < strips; i++) {
        const stripP = Math.max(0, Math.min(1, p * 2 - i * 0.1));
        ctx.rect(i * stripW, 0, stripW * stripP, h);
      }
      ctx.clip();
      drawB(1);
      ctx.restore();
      return;
    }
    case "pixelate": {
      // Dissolve via shrinking pixel grid of B
      drawA(1 - p);
      ctx.save();
      const cellSize = Math.max(2, Math.round(40 * (1 - e) + 4));
      const cols = Math.ceil(w / cellSize);
      const rows = Math.ceil(h / cellSize);
      ctx.globalAlpha = p;
      // Sample one pixel per cell from B and fill the cell with that color.
      // We do this by drawing B scaled down then scaled back up.
      const tmp = getTmpCanvas(cols, rows);
      const tmpCtx = tmp.getContext("2d");
      if (tmpCtx) {
        tmpCtx.imageSmoothingEnabled = false;
        tmpCtx.drawImage(frameB as CanvasImageSource, 0, 0, cols, rows);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, cols, rows, 0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }
  }
};

// Tiny reusable offscreen canvas for pixelate transition
let _tmpCanvas: HTMLCanvasElement | null = null;
const getTmpCanvas = (w: number, h: number): HTMLCanvasElement => {
  if (!_tmpCanvas) {
    _tmpCanvas = document.createElement("canvas");
  }
  if (_tmpCanvas.width !== w) _tmpCanvas.width = w;
  if (_tmpCanvas.height !== h) _tmpCanvas.height = h;
  return _tmpCanvas;
};

/**
 * Apply clip transform (rotation, flip) and color effects (brightness, contrast, saturate)
 * BEFORE drawing the source frame to the destination canvas.
 * The caller passes a draw callback that draws the source frame to (0, 0, w, h).
 */
export const withClipTransform = (
  ctx: CanvasRenderingContext2D,
  clip: { rotation: Rotation; flipH: boolean; flipV: boolean; effects: ClipEffects },
  canvasW: number,
  canvasH: number,
  drawFrame: () => void
) => {
  ctx.save();
  // CSS filter for color adjustments — supported by all modern browsers in canvas
  const f = clip.effects;
  ctx.filter = `brightness(${f.brightness}) contrast(${f.contrast}) saturate(${f.saturate})`;

  // Apply rotation + flip via transforms around the canvas centre
  ctx.translate(canvasW / 2, canvasH / 2);
  if (clip.rotation) ctx.rotate((clip.rotation * Math.PI) / 180);
  ctx.scale(clip.flipH ? -1 : 1, clip.flipV ? -1 : 1);
  ctx.translate(-canvasW / 2, -canvasH / 2);

  drawFrame();

  ctx.filter = "none";
  ctx.restore();
};

/**
 * Effective trimmed duration of a clip taking speed into account.
 * If speed = 2, the clip plays twice as fast → output duration is trim/speed.
 */
export const effectiveDuration = (clip: Pick<Clip, "trimStart" | "trimEnd" | "duration" | "speed">): number => {
  const raw = Math.max(0.001, (clip.trimEnd || clip.duration) - (clip.trimStart || 0));
  return raw / Math.max(0.1, clip.speed || 1);
};

/**
 * Map a timeline position inside one clip back to the source time, accounting
 * for trimStart and speed.
 */
export const timelineToSourceTime = (
  timeInClip: number,
  clip: Pick<Clip, "trimStart" | "speed">
): number => (clip.trimStart || 0) + timeInClip * Math.max(0.1, clip.speed || 1);
