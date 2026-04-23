import {
  app,
  BrowserWindow,
  ipcMain,
  Notification,
  Tray,
  Menu,
  nativeImage,
  screen,
  powerSaveBlocker,
} from "electron";
import path from "path";

// Set app identity BEFORE anything else — Windows uses this for taskbar & notifications
app.name = "Greencaller";
if (process.platform === "win32") {
  app.setAppUserModelId("com.greencaller.app");
}

let mainWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let powerSaveId: number | null = null;
let isQuitting = false;

const isDev = !app.isPackaged;
const iconPath = isDev
  ? path.join(__dirname, "..", "public", "app-icon.ico")
  : path.join(process.resourcesPath, "app-icon.ico");

// Pre-load the icon as a nativeImage for use everywhere
let appIcon: Electron.NativeImage;
try {
  appIcon = nativeImage.createFromPath(iconPath);
} catch {
  appIcon = nativeImage.createEmpty();
}

// ── Helpers ───────────────────────────────────────────────────────────────

/** Bring the main window to the foreground no matter what state it's in. */
function bringWindowToFront() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.setAlwaysOnTop(true);   // force above other windows
  mainWindow.focus();
  mainWindow.setAlwaysOnTop(false);  // then release so it behaves normally
}

// ── Window creation ───────────────────────────────────────────────────────

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "Greencaller",
    icon: appIcon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  // Remove the menu bar entirely
  mainWindow.setMenuBarVisibility(false);
  Menu.setApplicationMenu(null);

  // Keep WebSocket / WebRTC alive when hidden or minimized
  mainWindow.webContents.setBackgroundThrottling(false);

  if (isDev) {
    mainWindow.loadURL("http://localhost:8081");
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  // ── Close → hide to tray (don't destroy) ──────────────────────────────
  mainWindow.on("close", (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Prevent the OS from suspending the process (keeps SIP registered)
  if (powerSaveId === null) {
    powerSaveId = powerSaveBlocker.start("prevent-app-suspension");
  }
}

// ── System Tray ───────────────────────────────────────────────────────────

function createTray() {
  const trayIcon = appIcon.resize({ width: 16, height: 16 });
  tray = new Tray(trayIcon);
  tray.setToolTip("Greencaller");

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Show Greencaller",
      click: () => bringWindowToFront(),
    },
    { type: "separator" },
    {
      label: "Quit",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  // Single-click on tray icon → show the window
  tray.on("click", () => bringWindowToFront());
}

// ── IPC Handlers ──────────────────────────────────────────────────────────

let activeNotification: Electron.Notification | null = null;

function dismissNotification() {
  if (activeNotification) {
    activeNotification.close();
    activeNotification = null;
  }
}

ipcMain.on("incoming-call", (_event, caller: { number: string; name?: string }) => {
  if (!mainWindow) return;

  // Dismiss any previous notification
  dismissNotification();

  // Flash taskbar
  mainWindow.flashFrame(true);

  // Always bring window to front on incoming call (even from tray)
  bringWindowToFront();

  // Show native Windows notification with action buttons
  const title = caller.name || caller.number || "Unknown Caller";
  activeNotification = new Notification({
    title: "Incoming Call",
    body: `${title} is calling...`,
    icon: appIcon,
    urgency: "critical",
    actions: [
      { type: "button", text: "Answer" },
      { type: "button", text: "Decline" },
    ],
  });

  activeNotification.on("action", (_event, index) => {
    if (index === 0) {
      mainWindow?.webContents.send("answer-call");
    } else if (index === 1) {
      mainWindow?.webContents.send("decline-call");
    }
    dismissNotification();
  });

  activeNotification.on("click", () => {
    bringWindowToFront();
    dismissNotification();
  });

  activeNotification.on("close", () => {
    activeNotification = null;
  });

  activeNotification.show();
});

ipcMain.on("call-answered", () => {
  if (!mainWindow) return;
  dismissNotification();
  mainWindow.flashFrame(false);
});

ipcMain.on("call-ended", () => {
  if (!mainWindow) return;
  dismissNotification();
  mainWindow.flashFrame(false);
  hideCallOverlay();
});

// ── Mini Call Overlay ─────────────────────────────────────────────────────

function createCallOverlay(caller: { number: string; name?: string }) {
  if (overlayWindow) {
    overlayWindow.close();
    overlayWindow = null;
  }

  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  overlayWindow = new BrowserWindow({
    width: 320,
    height: 100,
    x: width - 340,
    y: height - 120,
    frame: false,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    transparent: true,
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: true,
    },
  });

  const callerLabel = caller.name || caller.number || "Unknown";
  const overlayHtml = `data:text/html;charset=utf-8,${encodeURIComponent(`
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body {
          margin: 0; font-family: system-ui, sans-serif;
          background: rgba(30,30,30,0.95); color: #fff;
          border-radius: 12px; padding: 16px; display: flex;
          align-items: center; gap: 12px; user-select: none;
          -webkit-app-region: drag;
        }
        .info { flex: 1; overflow: hidden; }
        .info .label { font-size: 11px; color: #aaa; }
        .info .name { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        button { -webkit-app-region: no-drag; border: none; border-radius: 50%; width: 36px; height: 36px; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 16px; }
        .answer { background: #22c55e; color: #fff; }
        .decline { background: #ef4444; color: #fff; }
      </style>
    </head>
    <body>
      <div class="info">
        <div class="label">Incoming Call</div>
        <div class="name">${callerLabel}</div>
      </div>
      <button class="answer" onclick="require('electron').ipcRenderer.send('overlay-answer')">&#9742;</button>
      <button class="decline" onclick="require('electron').ipcRenderer.send('overlay-decline')">&#10005;</button>
    </body>
    </html>
  `)}`;

  overlayWindow.loadURL(overlayHtml);
  overlayWindow.on("closed", () => {
    overlayWindow = null;
  });
}

function hideCallOverlay() {
  if (overlayWindow) {
    overlayWindow.close();
    overlayWindow = null;
  }
}

ipcMain.on("show-call-overlay", (_event, caller: { number: string; name?: string }) => {
  createCallOverlay(caller);
});

ipcMain.on("hide-call-overlay", () => {
  hideCallOverlay();
});

ipcMain.on("overlay-answer", () => {
  mainWindow?.webContents.send("answer-call");
  hideCallOverlay();
});

ipcMain.on("overlay-decline", () => {
  mainWindow?.webContents.send("decline-call");
  hideCallOverlay();
});

// ── App lifecycle ─────────────────────────────────────────────────────────

app.whenReady().then(() => {
  createTray();
  createMainWindow();
});

// On macOS "before-quit" also sets the flag so the close handler lets go
app.on("before-quit", () => {
  isQuitting = true;
  if (powerSaveId !== null) {
    powerSaveBlocker.stop(powerSaveId);
    powerSaveId = null;
  }
});

app.on("window-all-closed", () => {
  // On Windows the tray keeps the app alive; only quit when isQuitting is true
  if (isQuitting) app.quit();
});

app.on("activate", () => {
  if (mainWindow) {
    bringWindowToFront();
  } else {
    createMainWindow();
  }
});
