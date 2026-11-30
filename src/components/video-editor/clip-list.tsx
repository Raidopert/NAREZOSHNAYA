"use client";

import { useRef, useState } from "react";
import { Clip, formatTime, FitMode, TransitionType, Rotation } from "@/lib/video-types";
import { TRANSITIONS } from "@/lib/transitions";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  Volume2,
  VolumeX,
  Upload,
  Film,
  Scissors,
  ChevronDown,
  ChevronUp,
  Copy,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Sparkles,
  Sliders,
  Wand2,
} from "lucide-react";

type Props = {
  clips: Clip[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onChange: (id: string, patch: Partial<Clip>) => void;
  onSplit: (id: string) => void;
  onDuplicate: (id: string) => void;
};

const TRIM_MIN = 0.2;
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3];

export function ClipList({
  clips,
  onAddFiles,
  onRemove,
  onMove,
  onChange,
  onSplit,
  onDuplicate,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [expandedTrim, setExpandedTrim] = useState<Record<string, boolean>>({});
  const [expandedFx, setExpandedFx] = useState<Record<string, boolean>>({});

  const toggleTrim = (id: string) =>
    setExpandedTrim((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleFx = (id: string) =>
    setExpandedFx((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">
          Клипы ({clips.length})
        </h2>
        <Button
          type="button"
          size="sm"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="size-4" />
          Добавить видео
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onAddFiles(e.target.files);
            }
            e.currentTarget.value = "";
          }}
        />
      </div>

      {clips.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 p-8 text-center border-dashed">
          <Film className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Перетащите видеофайлы сюда или нажмите «Добавить видео».
            <br />
            Поддерживаются MP4, WebM, MOV и другие форматы браузера.
          </p>
        </Card>
      ) : (
        <ol className="flex flex-col gap-2 max-h-[640px] overflow-y-auto pr-1">
          {clips.map((clip, idx) => {
            const trimStart = clip.trimStart || 0;
            const trimEnd = clip.trimEnd || clip.duration;
            const speed = clip.speed || 1;
            const trimmedDuration = Math.max(0, (trimEnd - trimStart) / speed);
            const isTrimmed = trimEnd - trimStart < clip.duration - 0.05;
            const isModified =
              clip.rotation !== 0 ||
              clip.flipH ||
              clip.flipV ||
              speed !== 1 ||
              clip.effects.brightness !== 1 ||
              clip.effects.contrast !== 1 ||
              clip.effects.saturate !== 1 ||
              clip.transitionIn !== "none";
            const trimOpen = !!expandedTrim[clip.id];
            const fxOpen = !!expandedFx[clip.id];

            return (
              <li key={clip.id}>
                <Card className="p-3">
                  <div className="flex gap-3">
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {idx + 1}
                      </span>
                      {clip.thumbnail ? (
                        <img
                          src={clip.thumbnail}
                          alt={clip.name}
                          className="size-16 rounded-md object-cover ring-1 ring-border bg-muted"
                          style={{
                            transform: `rotate(${clip.rotation}deg) scaleX(${clip.flipH ? -1 : 1}) scaleY(${clip.flipV ? -1 : 1})`,
                            filter: `brightness(${clip.effects.brightness}) contrast(${clip.effects.contrast}) saturate(${clip.effects.saturate})`,
                          }}
                        />
                      ) : (
                        <div className="size-16 rounded-md bg-muted ring-1 ring-border flex items-center justify-center">
                          <Film className="size-5 text-muted-foreground" />
                        </div>
                      )}
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          onClick={() => onMove(clip.id, "up")}
                          disabled={idx === 0}
                          aria-label="Выше"
                        >
                          <ArrowUp className="size-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          onClick={() => onMove(clip.id, "down")}
                          disabled={idx === clips.length - 1}
                          aria-label="Ниже"
                        >
                          <ArrowDown className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className="text-xs font-medium truncate"
                          title={clip.name}
                        >
                          {clip.name}
                        </p>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {formatTime(trimmedDuration)}
                            {(isTrimmed || speed !== 1) && (
                              <span className="text-muted-foreground/70">
                                {" "}
                                / {formatTime(clip.duration)}
                              </span>
                            )}
                            {speed !== 1 && (
                              <span className="text-primary ml-1">
                                ×{speed}
                              </span>
                            )}
                          </span>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7 text-destructive hover:text-destructive"
                            onClick={() => onRemove(clip.id)}
                            aria-label="Удалить"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Action buttons row */}
                      <div className="flex flex-wrap gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => onSplit(clip.id)}
                          title="Разделить клип в позиции предпросмотра"
                        >
                          <Scissors className="size-3" />
                          Разделить
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => onDuplicate(clip.id)}
                          title="Дублировать клип"
                        >
                          <Copy className="size-3" />
                          Копия
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            onChange(clip.id, {
                              rotation: ((clip.rotation + 90) % 360) as Rotation,
                            })
                          }
                          title="Повернуть на 90°"
                        >
                          <RotateCw className="size-3" />
                          {clip.rotation || 0}°
                        </Button>
                        <Button
                          size="sm"
                          variant={clip.flipH ? "secondary" : "outline"}
                          className="h-7 px-2 text-[11px]"
                          onClick={() => onChange(clip.id, { flipH: !clip.flipH })}
                          title="Зеркало по горизонтали"
                        >
                          <FlipHorizontal className="size-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant={clip.flipV ? "secondary" : "outline"}
                          className="h-7 px-2 text-[11px]"
                          onClick={() => onChange(clip.id, { flipV: !clip.flipV })}
                          title="Зеркало по вертикали"
                        >
                          <FlipVertical className="size-3" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
                        <label className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Звук</span>
                          <Switch
                            checked={!clip.muted}
                            onCheckedChange={(v) =>
                              onChange(clip.id, { muted: !v })
                            }
                            aria-label="Звук клипа"
                          />
                        </label>

                        <label className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground flex items-center gap-1">
                            {clip.muted ? (
                              <VolumeX className="size-3" />
                            ) : (
                              <Volume2 className="size-3" />
                            )}
                            Громк.
                          </span>
                          <span className="font-mono w-8 text-right">
                            {Math.round(clip.volume * 100)}%
                          </span>
                        </label>

                        <div className="col-span-2">
                          <Slider
                            value={[Math.round(clip.volume * 100)]}
                            min={0}
                            max={100}
                            step={1}
                            onValueChange={([v]) =>
                              onChange(clip.id, {
                                volume: v / 100,
                                muted: false,
                              })
                            }
                            disabled={clip.muted}
                          />
                        </div>

                        <label className="flex items-center justify-between gap-2 col-span-2">
                          <span className="text-muted-foreground">Подгонка</span>
                          <Select
                            value={clip.fitMode}
                            onValueChange={(v) =>
                              onChange(clip.id, {
                                fitMode: v as FitMode,
                              })
                            }
                          >
                            <SelectTrigger className="h-7 w-40 text-[11px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="cover">
                                Заполнить (обрезка)
                              </SelectItem>
                              <SelectItem value="contain">
                                Вписать (полностью)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </label>

                        <label className="flex items-center justify-between gap-2 col-span-2">
                          <span className="text-muted-foreground">Скорость</span>
                          <Select
                            value={String(speed)}
                            onValueChange={(v) =>
                              onChange(clip.id, { speed: parseFloat(v) })
                            }
                          >
                            <SelectTrigger className="h-7 w-24 text-[11px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {SPEEDS.map((s) => (
                                <SelectItem key={s} value={String(s)}>
                                  {s}×{s < 1 ? " (медл.)" : s > 1 ? " (быстро)" : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </label>
                      </div>

                      {/* Trim toggle */}
                      <button
                        type="button"
                        onClick={() => toggleTrim(clip.id)}
                        className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground hover:text-foreground transition-colors py-1 px-2 -mx-2 rounded-md hover:bg-accent/40"
                        aria-expanded={trimOpen}
                      >
                        <span className="flex items-center gap-1.5">
                          <Scissors className="size-3" />
                          Обрезка
                          {isTrimmed && (
                            <span className="text-primary font-medium">
                              · {formatTime(trimStart)} →{" "}
                              {formatTime(trimEnd)}
                            </span>
                          )}
                        </span>
                        {trimOpen ? (
                          <ChevronUp className="size-3" />
                        ) : (
                          <ChevronDown className="size-3" />
                        )}
                      </button>

                      {trimOpen && (
                        <div className="flex flex-col gap-2 pt-1">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-muted-foreground">
                                Начало
                              </span>
                              <span className="font-mono">
                                {formatTime(trimStart)}
                              </span>
                            </div>
                            <Slider
                              value={[trimStart]}
                              min={0}
                              max={Math.max(TRIM_MIN, clip.duration - TRIM_MIN)}
                              step={0.1}
                              onValueChange={([v]) => {
                                const newStart = Math.min(
                                  v,
                                  trimEnd - TRIM_MIN
                                );
                                onChange(clip.id, { trimStart: newStart });
                              }}
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-muted-foreground">
                                Конец
                              </span>
                              <span className="font-mono">
                                {formatTime(trimEnd)}
                              </span>
                            </div>
                            <Slider
                              value={[trimEnd]}
                              min={TRIM_MIN}
                              max={clip.duration}
                              step={0.1}
                              onValueChange={([v]) => {
                                const newEnd = Math.max(
                                  v,
                                  trimStart + TRIM_MIN
                                );
                                onChange(clip.id, { trimEnd: newEnd });
                              }}
                            />
                          </div>
                          {isTrimmed && (
                            <button
                              type="button"
                              onClick={() =>
                                onChange(clip.id, {
                                  trimStart: 0,
                                  trimEnd: clip.duration,
                                })
                              }
                              className="text-[11px] text-muted-foreground hover:text-foreground self-start"
                            >
                              Сбросить обрезку
                            </button>
                          )}
                        </div>
                      )}

                      {/* Effects & transition toggle */}
                      <button
                        type="button"
                        onClick={() => toggleFx(clip.id)}
                        className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground hover:text-foreground transition-colors py-1 px-2 -mx-2 rounded-md hover:bg-accent/40"
                        aria-expanded={fxOpen}
                      >
                        <span className="flex items-center gap-1.5">
                          <Wand2 className="size-3" />
                          Эффекты и переходы
                          {isModified && (
                            <span className="text-primary font-medium">
                              · применено
                            </span>
                          )}
                        </span>
                        {fxOpen ? (
                          <ChevronUp className="size-3" />
                        ) : (
                          <ChevronDown className="size-3" />
                        )}
                      </button>

                      {fxOpen && (
                        <div className="flex flex-col gap-3 pt-1">
                          {/* Color adjustments */}
                          <div className="flex flex-col gap-2">
                            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Sliders className="size-3" />
                              Цветокоррекция
                            </span>
                            {(
                              [
                                ["brightness", "Яркость", 0.2, 2],
                                ["contrast", "Контраст", 0.2, 2],
                                ["saturate", "Насыщенность", 0, 2],
                              ] as const
                            ).map(([key, label, min, max]) => (
                              <div key={key} className="flex flex-col gap-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-muted-foreground">
                                    {label}
                                  </span>
                                  <span className="font-mono">
                                    {Math.round(clip.effects[key] * 100)}%
                                  </span>
                                </div>
                                <Slider
                                  value={[Math.round(clip.effects[key] * 100)]}
                                  min={Math.round(min * 100)}
                                  max={Math.round(max * 100)}
                                  step={1}
                                  onValueChange={([v]) =>
                                    onChange(clip.id, {
                                      effects: {
                                        ...clip.effects,
                                        [key]: v / 100,
                                      },
                                    })
                                  }
                                />
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                onChange(clip.id, {
                                  effects: {
                                    brightness: 1,
                                    contrast: 1,
                                    saturate: 1,
                                  },
                                })
                              }
                              className="text-[11px] text-muted-foreground hover:text-foreground self-start"
                            >
                              Сбросить цвет
                            </button>
                          </div>

                          {/* Transition picker */}
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-muted-foreground flex items-center gap-1">
                                <Sparkles className="size-3" />
                                Переход к этому клипу
                              </span>
                              <span className="font-mono">
                                {clip.transitionDuration.toFixed(1)} c
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1 max-h-40 overflow-y-auto p-1 rounded-md bg-muted/50">
                              {TRANSITIONS.map((t) => (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() =>
                                    onChange(clip.id, { transitionIn: t.id })
                                  }
                                  className={
                                    "flex flex-col items-center gap-0.5 p-1 rounded text-[10px] transition-colors " +
                                    (clip.transitionIn === t.id
                                      ? "bg-primary text-primary-foreground ring-1 ring-primary"
                                      : "hover:bg-accent text-muted-foreground hover:text-foreground")
                                  }
                                  title={t.description}
                                >
                                  <span className="text-base leading-none">
                                    {t.glyph}
                                  </span>
                                  <span className="leading-tight text-center">
                                    {t.label}
                                  </span>
                                </button>
                              ))}
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className="text-[11px] text-muted-foreground">
                                Длительность перехода
                              </span>
                              <Slider
                                value={[Math.round(clip.transitionDuration * 10)]}
                                min={2}
                                max={30}
                                step={1}
                                onValueChange={([v]) =>
                                  onChange(clip.id, {
                                    transitionDuration: v / 10,
                                  })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
