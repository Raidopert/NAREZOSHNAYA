/* eslint-disable @typescript-eslint/no-require-imports */
// Electron main process — boots a tiny static HTTP server that serves the
// Next.js `out/` folder, then opens a BrowserWindow pointed at it.
//
// Why an HTTP server instead of file:// ?
//  - ffmpeg.wasm uses dynamic import() and fetch() against blob URLs —
//    both require an http(s) origin to work.
//  - Web Workers can't be spawned from file:// in Electron.
//  - Same-origin policy for canvas / MediaRecorder behaves correctly.
//
// In production, this file is bundled into the Electron app. The `out/`
// folder ships as a resource next to the binary.

const { app, BrowserWindow, shell, Menu, screen } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 42513; // unlikely to clash with anything
const ROOT = path.join(__dirname, "..", "out");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".wasm": "application/wasm",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

let server = null;

const startServer = () =>
  new Promise((resolve) => {
    server = http.createServer((req, res) => {
      try {
        let urlPath = decodeURIComponent(req.url.split("?")[0]);
        // Strip trailing slash so we look up the actual file
        if (urlPath.endsWith("/") && urlPath.length > 1) {
          urlPath = urlPath.slice(0, -1);
        }
        let filePath = path.join(ROOT, urlPath);
        // Default to index.html for directory paths
        if (!filePath.startsWith(ROOT)) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
        if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
          filePath = path.join(filePath, "index.html");
        }
        if (!fs.existsSync(filePath)) {
          // SPA fallback for unknown paths
          filePath = path.join(ROOT, "index.html");
        }
        const ext = path.extname(filePath).toLowerCase();
        const mime = MIME[ext] || "application/octet-stream";
        const data = fs.readFileSync(filePath);
        res.writeHead(200, {
          "Content-Type": mime,
          "Cache-Control": "no-cache",
        });
        res.end(data);
      } catch (err) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("Server error: " + err.message);
      }
    });
    server.listen(PORT, "127.0.0.1", () => resolve());
  });

let mainWindow = null;

const createWindow = async () => {
  await startServer();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#0a0a0a",
    title: "Видеомиксер",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // We don't expose any native APIs to the renderer — the app stays a
      // pure web page, just bundled into Electron for desktop install.
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${PORT}/`);

  // Open external links in the user's default browser, not in the app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  // --- Window management: half-screen split for "check on half the screen"
  // behaviour like Win+Left / Win+Right on Windows 11. ---
  const snapToHalf = (side) => {
    if (!mainWindow) return;
    const display = screen.getDisplayMatching(mainWindow.getBounds());
    const work = display.workArea;
    const w = Math.floor(work.width / 2);
    const h = work.height;
    if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
    if (side === "left") {
      mainWindow.setBounds({ x: work.x, y: work.y, width: w, height: h });
    } else if (side === "right") {
      mainWindow.setBounds({ x: work.x + w, y: work.y, width: w, height: h });
    } else if (side === "top") {
      // Maximize vertically, keep current width/position
      mainWindow.setBounds({
        x: mainWindow.getBounds().x,
        y: work.y,
        width: mainWindow.getBounds().width,
        height: h,
      });
    }
  };

  // --- Menu with window-management shortcuts ---
  const isMac = process.platform === "darwin";
  const menu = Menu.buildFromTemplate([
    {
      label: "Файл",
      submenu: [isMac ? { role: "close" } : { role: "quit" }],
    },
    {
      label: "Вид",
      submenu: [
        {
          label: "Полный экран",
          accelerator: "F11",
          click: () => {
            if (!mainWindow) return;
            mainWindow.setFullScreen(!mainWindow.isFullScreen());
          },
        },
        {
          label: "Половина экрана слева",
          accelerator: "CmdOrCtrl+Shift+Left",
          click: () => snapToHalf("left"),
        },
        {
          label: "Половина экрана справа",
          accelerator: "CmdOrCtrl+Shift+Right",
          click: () => snapToHalf("right"),
        },
        {
          label: "На всю высоту",
          accelerator: "CmdOrCtrl+Shift+Up",
          click: () => snapToHalf("top"),
        },
        { type: "separator" },
        { role: "reload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
      ],
    },
    {
      label: "Окно",
      submenu: [{ role: "minimize" }],
    },
  ]);
  Menu.setApplicationMenu(menu);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
};

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (server) {
    server.close();
    server = null;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});

// ffmpeg.wasm spins up Web Workers that may keep the event loop alive —
// make sure the app can actually exit when the user closes it.
app.on("before-quit", () => {
  if (server) {
    try {
      server.close();
    } catch {
      /* ignore */
    }
    server = null;
  }
});
