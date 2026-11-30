"use client";

import { useRef, useState } from "react";
import { VoiceTrack, formatTime } from "@/lib/video-types";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Card } from "@/components/ui/card";
import {
  Trash2,
  Mic,
  Square,
  Upload,
  Music,
  Circle,
  Copy,
} from "lucide-react";

type Props = {
  voices: VoiceTrack[];
  totalDuration: number;
  onAddFile: (file: File) => void;
  onAddRecorded: (file: File, duration: number) => void;
  onRemove: (id: string) => void;
  onChange: (id: string, patch: Partial<VoiceTrack>) => void;
  onDuplicate: (id: string) => void;
};

export function VoicePanel({
  voices,
  totalDuration,
  onAddFile,
  onAddRecorded,
  onRemove,
  onChange,
  onDuplicate,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setIsRecording(false);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const file = new File([blob], `Озвучка-${Date.now()}.webm`, {
          type: "audio/webm",
        });
        const audio = document.createElement("audio");
        audio.preload = "metadata";
        audio.src = URL.createObjectURL(blob);
        audio.onloadedmetadata = () => {
          const dur = isFinite(audio.duration) ? audio.duration : 0;
          onAddRecorded(file, dur);
        };
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      setRecSeconds(0);
      timerRef.current = setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      alert(
        "Не удалось получить доступ к микрофону. Разрешите доступ в браузере."
      );
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">
          Озвучка ({voices.length})
        </h2>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={isRecording ? "destructive" : "outline"}
            onClick={isRecording ? stopRecording : startRecording}
          >
            {isRecording ? (
              <>
                <Square className="size-4" />
                Стоп ({formatTime(recSeconds)})
              </>
            ) : (
              <>
                <Mic className="size-4" />
                Записать
              </>
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="size-4" />
            Аудио
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              files.forEach((f) => onAddFile(f));
              e.currentTarget.value = "";
            }}
          />
        </div>
      </div>

      {isRecording && (
        <Card className="p-3 flex items-center gap-2 border-destructive/40 bg-destructive/5">
          <Circle className="size-3 fill-destructive text-destructive animate-pulse" />
          <span className="text-xs">Идёт запись с микрофона…</span>
        </Card>
      )}

      {voices.length === 0 && !isRecording ? (
        <Card className="flex flex-col items-center justify-center gap-2 p-6 text-center border-dashed">
          <Music className="size-6 text-muted-foreground" />
          <p className="text-xs text-muted-foreground">
            Запишите озвучку с микрофона или загрузите аудиофайлы.
            <br />
            Каждый блок — отдельный фрагмент: расставьте их по таймлайну.
          </p>
        </Card>
      ) : (
        <ol className="flex flex-col gap-2 max-h-[480px] overflow-y-auto pr-1">
          {voices.map((v) => (
            <li key={v.id}>
              <Card className="p-3">
                <div className="flex items-start gap-3">
                  {v.kind === "recorded" ? (
                    <Mic className="size-4 mt-0.5 text-primary shrink-0" />
                  ) : (
                    <Music className="size-4 mt-0.5 text-primary shrink-0" />
                  )}
                  <div className="flex flex-col gap-2 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className="text-xs font-medium truncate"
                        title={v.name}
                      >
                        {v.name}
                      </p>
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {formatTime(v.duration)}
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          onClick={() => onDuplicate(v.id)}
                          aria-label="Дублировать"
                          title="Дублировать блок"
                        >
                          <Copy className="size-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7 text-destructive hover:text-destructive"
                          onClick={() => onRemove(v.id)}
                          aria-label="Удалить"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                      <span className="text-muted-foreground">Старт</span>
                      <span className="text-muted-foreground">Громкость</span>
                      <span className="font-mono">
                        {formatTime(v.startTime)}
                      </span>
                      <span className="font-mono">
                        {Math.round(v.volume * 100)}%
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3">
                      <Slider
                        value={[Math.round(v.startTime * 10) / 10]}
                        min={0}
                        max={Math.max(1, Math.ceil(totalDuration))}
                        step={0.1}
                        onValueChange={([val]) =>
                          onChange(v.id, { startTime: val })
                        }
                      />
                      <Slider
                        value={[Math.round(v.volume * 100)]}
                        min={0}
                        max={100}
                        step={1}
                        onValueChange={([val]) =>
                          onChange(v.id, { volume: val / 100 })
                        }
                      />
                    </div>

                    <audio
                      src={v.url}
                      controls
                      className="w-full h-7 mt-1"
                      preload="metadata"
                    />
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
