# Видеомиксер

Простой бесплатный видеоредактор для браузера и десктопа. Загрузите свои клипы, выберите формат — клипы автоматически подгонятся под размер, добавьте озвучку и экспортируйте готовое видео в WebM или MP4. Всё происходит локально, файлы никуда не загружаются.

## Возможности

- **Загрузка клипов** — перетащите файлы или нажмите «Добавить видео». Поддерживаются MP4, WebM, MOV и другие форматы браузера.
- **5 готовых форматов** — YouTube 16:9, Reels/TikTok 9:16, Instagram 1:1, Instagram 4:5, Twitter/X 16:9. Каждый клип подгоняется под выбранный размер: «Заполнить» (обрезка) или «Вписать» (с полосами).
- **Обрезка начала/конца** — раскрывающаяся секция «Обрезка» в карточке клипа с двумя слайдерами.
- **Раскадровка на таймлайне** — при загрузке генерируется 5 превью-кадров, они отображаются в полосе клипа и фильтруются по диапазону обрезки.
- **Drag-and-drop** — перетаскивайте клипы прямо в полосе таймлайна для перестановки. Блоки озвучки перетаскиваются по оси времени — меняется их старт.
- **Озвучка** — запись с микрофона прямо в браузере или загрузка аудиофайла. У каждой дорожки — своя громкость и время старта.
- **Предпросмотр** — canvas с play/pause, перемоткой по таймлайну, корректным переключением между клипами и синхронизацией озвучки.
- **Экспорт в WebM или MP4** — WebM рендерится прямо в браузере (canvas.captureStream + Web Audio API + MediaRecorder). MP4 конвертируется через ffmpeg.wasm (H.264 + AAC, faststart).
- **Сохранение проекта** — формат, формат экспорта и метаданные клипов (обрезка, громкость, порядок) сохраняются в localStorage. При следующем открытии появится баннер «Восстановить проект».

## Технологии

- Next.js 16 + TypeScript + Tailwind CSS 4 + shadcn/ui
- @ffmpeg/ffmpeg 0.12.x (для MP4-экспорта, ядро подгружается с unpkg при первом запуске)
- Electron 35 + electron-builder 26 (для десктоп-сборки)

## Запуск в браузере (разработка)

```bash
bun install
bun run dev
```

Откройте http://localhost:3000

## Запуск как десктоп-приложение (разработка)

```bash
bun run electron:dev
```

Эта команда параллельно запускает Next.js dev-сервер и Electron-окно, указывающее на него.

## Сборка десктоп-приложения

### Windows (.exe с NSIS-установщиком)

На Windows-машине:

```bash
bun install
bun run electron:dist:win
```

Готовый установщик появится в `release/Видеомиксер-Setup-1.0.0.exe`.

### Linux (AppImage + .deb)

```bash
bun install
bun run electron:dist:linux
```

Результат в `release/videomixer-1.0.0.AppImage` и `release/videomixer_1.0.0_amd64.deb`.

### macOS (.dmg)

```bash
bun install
bun run electron:dist:mac
```

Результат в `release/Видеомиксер-1.0.0.dmg` (нужна macOS для подписи).

### Только статика (без Electron)

Если нужно просто собрать Next.js в статику для хостинга:

```bash
bun run build
```

Результат в папке `out/`. Можно открыть через любой статический хостинг (Vercel, Netlify, nginx, GitHub Pages).

## Структура проекта

```
.
├── electron/
│   └── main.cjs          # Electron main: поднимает HTTP-сервер для out/, открывает окно
├── build/
│   ├── icon.png          # Иконка приложения (генерируется скриптом)
│   ├── icon.ico          # Иконка для Windows
│   └── icon-{16..512}.png
├── public/
│   ├── logo.svg
│   └── ffmpeg-worker.js  # Fallback-воркер @ffmpeg/ffmpeg
├── scripts/
│   └── make-icons.py     # Скрипт регенерации иконок (python3 + Pillow + cairosvg)
├── src/
│   ├── app/
│   │   ├── page.tsx      # Главная страница (редактор)
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/           # shadcn/ui компоненты
│   │   └── video-editor/
│   │       ├── format-picker.tsx
│   │       ├── clip-list.tsx
│   │       ├── voice-panel.tsx
│   │       └── preview-stage.tsx
│   └── lib/
│       ├── video-types.ts    # Типы Clip, VoiceTrack, FormatPreset, ExportFormat, ClipMeta
│       ├── video-engine.ts   # Экспорт WebM + конвертация в MP4 через ffmpeg.wasm
│       └── utils.ts
├── package.json
├── next.config.ts           # output: 'export' для static export
└── README.md
```

## Запуск .exe на Windows без сборки

Если у вас нет возможности собрать под Windows, можно использовать GitHub Actions для cross-platform сборки. Пример workflow в `.github/workflows/build.yml`:

```yaml
name: Build desktop apps
on:
  push:
    tags: ['v*']
jobs:
  windows:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install
      - run: bun run build
      - run: bun run electron:dist:win
      - uses: actions/upload-artifact@v4
        with:
          name: windows-exe
          path: release/*.exe
```

## Публикация на GitHub

```bash
# 1. Создайте репозиторий на GitHub (без README, .gitignore — они уже здесь)

# 2. Инициализируйте локальный git и сделайте первый коммит
git init
git add .
git commit -m "Видеомиксер — видеоредактор с обрезкой, озвучкой, WebM/MP4 экспортом"

# 3. Привяжите remote и запушьте
git remote add origin https://github.com/USERNAME/REPO.git
git branch -M main
git push -u origin main
```

После пуши можно настроить GitHub Actions для автоматической сборки .exe при создании тега.

## Лицензия

MIT — делайте с кодом что хотите.
