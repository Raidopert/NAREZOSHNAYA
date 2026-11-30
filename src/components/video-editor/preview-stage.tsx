"use client";

import { useEffect, useRef, useState } from "react";
import { Clip, VoiceTrack, FormatPreset, fitToCanvas, formatTime } from "@/lib/video-types";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Play, Pause, SkipBack, SkipForward, Maximize2, Minimize2 } from "lucide-react";

type Props = {
  clips: Clip[];
  voices: VoiceTrack[];
  format: FormatPreset;
  isPlaying: boolean;
  currentTime: number;
  totalDuration: number;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onPrev: () => void;
  onNext: () => void;
  registerVideoEl: (el: HTMLVideoElement | null) => void;
  registerCanvas: (el: HTMLCanvasElement | null) => void;
};

export function PreviewStage({
  clips,
  format,
  isPlaying,
  currentTime,
  totalDuration,
  onTogglePlay,
  onSeek,
  onPrev,
  onNext,
  registerVideoEl,
  registerCanvas,
}: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Compute aspect-driven height for the preview canvas (fit within ~60vh).
  const aspect = format.width / format.height;
  const maxPreviewH = 420;
  const previewH = Math.min(maxPreviewH, Math.round(560 / aspect));
  const previewW = Math.round(previewH * aspect);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      /* ignore — user denied or unsupported */
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        ref={wrapperRef}
        className="relative bg-black rounded-xl overflow-hidden ring-1 ring-border shadow-sm flex items-center justify-center"
        style={{
          width: isFullscreen ? "100%" : `${previewW}px`,
          height: isFullscreen ? "100%" : `${previewH}px`,
        }}
      >
        <canvas
          ref={registerCanvas}
          width={format.width}
          height={format.height}
          className={isFullscreen ? "max-w-full max-h-full" : "absolute inset-0 size-full"}
        />
        {clips.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white/70 p-6">
            <p className="text-sm">Предпросмотр появится после добавления клипов</p>
          </div>
        )}
        <Button
          size="icon"
          variant="ghost"
          className="absolute top-2 right-2 z-10 text-white/80 hover:text-white hover:bg-white/10"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? "Выйти из полного экрана" : "Полный экран"}
          title={isFullscreen ? "Выйти из полного экрана (Esc)" : "Полный экран"}
        >
          {isFullscreen ? (
            <Minimize2 className="size-4" />
          ) : (
            <Maximize2 className="size-4" />
          )}
        </Button>
      </div>

      <div className="flex items-center gap-2 w-full max-w-md">
        <Button
          size="icon"
          variant="outline"
          onClick={onPrev}
          disabled={clips.length === 0}
          aria-label="К началу"
        >
          <SkipBack className="size-4" />
        </Button>
        <Button
          size="icon"
          onClick={onTogglePlay}
          disabled={clips.length === 0}
          aria-label={isPlaying ? "Пауза" : "Play"}
          className="size-10"
        >
          {isPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
        </Button>
        <Button
          size="icon"
          variant="outline"
          onClick={onNext}
          disabled={clips.length === 0}
          aria-label="В конец"
        >
          <SkipForward className="size-4" />
        </Button>

        <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
          {formatTime(currentTime)} / {formatTime(totalDuration)}
        </span>

        <div className="flex-1">
          <Slider
            value={[currentTime]}
            min={0}
            max={Math.max(0.1, totalDuration)}
            step={0.05}
            onValueChange={([v]) => onSeek(v)}
            disabled={clips.length === 0}
          />
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground text-center">
        Формат: {format.label} · {format.width}×{format.height}
      </p>

      {/* Hidden video element used for preview playback */}
      <video
        ref={registerVideoEl}
        className="hidden"
        playsInline
        muted={false}
      />
    </div>
  );
}
