const { app, BrowserWindow, ipcMain } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const parsedPort = Number(process.env.PORT || 5000);
const API_PORT =
  Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
    ? parsedPort
    : 5000;
const isWin = process.platform === 'win32';
const isMac = process.platform === 'darwin';
let apiProcess = null;
let startingApiPromise = null;
let isQuitting = false;
let mainWindow = null;

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
}

function isApiReachable() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${API_PORT}/api/health`, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve(false);
        return;
      }
      let body = '';
      res.setEncoding('utf-8');
      res.on('data', (chunk) => {
        if (body.length < 4096) body += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve(parsed && parsed.status === 'ok');
        } catch {
          resolve(false);
        }
      });
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForApi(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isApiReachable()) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function startEmbeddedApiIfNeeded() {
  if (isQuitting || apiProcess) return;
  if (startingApiPromise) return startingApiPromise;

  startingApiPromise = (async () => {
    if (isQuitting || (await isApiReachable()) || isQuitting || apiProcess) {
      return;
    }

    const isPackaged = app.isPackaged;
    const apiEntry = isPackaged
      ? path.join(process.resourcesPath, 'api', 'server.cjs')
      : path.resolve(__dirname, '..', 'api', 'dist', 'index.js');
    const apiCwd = isPackaged
      ? path.join(app.getPath('userData'), 'knault-data')
      : path.resolve(__dirname, '..', 'api');

    if (!fs.existsSync(apiEntry)) {
      console.warn(`[knault desktop] API build not found at ${apiEntry}. Run "pnpm build" first.`);
      return;
    }
    fs.mkdirSync(apiCwd, { recursive: true });
    if (isQuitting) return;

    apiProcess = spawn(process.execPath, [apiEntry], {
      cwd: apiCwd,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        PORT: String(API_PORT),
        ALLOW_NULL_ORIGIN: 'true',
      },
      stdio: 'inherit',
    });

    apiProcess.on('exit', () => {
      apiProcess = null;
    });

    await waitForApi();
  })().finally(() => {
    startingApiPromise = null;
  });

  return startingApiPromise;
}

function stopEmbeddedApi() {
  if (apiProcess) {
    apiProcess.kill();
    apiProcess = null;
  }
}

function getTitleBarOverlay(theme) {
  if (theme === 'light') {
    return { color: '#faf9f6', symbolColor: '#334155', height: 48 };
  }
  return { color: '#212730', symbolColor: '#d1d7e0', height: 48 };
}

function createWindow() {
  const iconPath = path.join(__dirname, 'build', 'icon.png');
  const windowChromeOptions = isWin
    ? {
        titleBarStyle: 'hidden',
        titleBarOverlay: getTitleBarOverlay('dark'),
      }
    : isMac
      ? {
          titleBarStyle: 'hiddenInset',
          trafficLightPosition: { x: 14, y: 14 },
        }
      : {};

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#1c2129',
    title: 'knault',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: !isMac,
    ...windowChromeOptions,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    const indexPath = app.isPackaged
      ? path.join(process.resourcesPath, 'web', 'index.html')
      : path.resolve(__dirname, '..', 'web', 'dist', 'index.html');
    mainWindow.loadFile(indexPath);
  }
}

ipcMain.on('theme:changed', (_event, theme) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const safeTheme = theme === 'light' ? 'light' : 'dark';
  mainWindow.setBackgroundColor(safeTheme === 'light' ? '#f8fafc' : '#1c2129');
  if (isWin && typeof mainWindow.setTitleBarOverlay === 'function') {
    mainWindow.setTitleBarOverlay(getTitleBarOverlay(safeTheme));
  }
});

app.whenReady().then(() => {
  if (!hasSingleInstanceLock) return;
  // Open the window immediately while the embedded API boots in parallel
  createWindow();
  startEmbeddedApiIfNeeded().catch((err) => {
    console.error('[knault desktop] Embedded API failed to start:', err);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      startEmbeddedApiIfNeeded().catch((err) => {
        console.error('[knault desktop] Embedded API failed to start:', err);
      });
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  stopEmbeddedApi();
});

app.on('window-all-closed', () => {
  if (!isMac) {
    stopEmbeddedApi();
    app.quit();
  }
});
