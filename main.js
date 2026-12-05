const { app, BrowserWindow, ipcMain, dialog, globalShortcut } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

let manager = null;
const wins = new Map();
const overlayItems = new Map();
let settings = [];
let ignoreMouse = false;

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2), 'utf8');
  } catch (error) {
    console.error('설정 저장 실패:', error);
  }
}

function loadSettings() {
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    settings = Array.isArray(parsed)
      ? parsed.filter(item => item && Number.isInteger(item.id) && item.id >= 0 && item.id < 10).slice(0, 10)
      : [];
  } catch {
    settings = [];
  }
}

function displayItem(item) {
  return {
    ...item,
    displaySrc: item.kind === 'file' ? pathToFileURL(item.src).href : item.src
  };
}

function managerOpen() {
  if (manager && !manager.isDestroyed()) {
    manager.show();
    manager.focus();
    return;
  }

  manager = new BrowserWindow({
    width: 980,
    height: 680,
    minWidth: 760,
    minHeight: 540,
    backgroundColor: '#151821',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  manager.loadFile(path.join(__dirname, 'index.html'));
  manager.on('closed', () => { manager = null; });
}

function createOverlay(item) {
  if (!item || !Number.isInteger(item.id) || item.id < 0 || item.id > 9 || typeof item.src !== 'string' || !item.src) {
    return;
  }

  const existing = wins.get(item.id);
  if (existing && !existing.isDestroyed()) {
    overlayItems.set(item.id, item);
    existing.webContents.send('update', displayItem(item));
    existing.webContents.send('lock', !!item.locked);
    if (existing.isMinimized()) existing.restore();
    existing.setSkipTaskbar(true);
    existing.show();
    existing.setAlwaysOnTop(true);
    return;
  }

  // Use the most recently saved bounds if the renderer has not refreshed them.
  const saved = settings.find(entry => entry.id === item.id);
  const bounds = item.bounds || (saved && saved.bounds) || {
    x: 100 + item.id * 25,
    y: 100 + item.id * 25,
    width: 320,
    height: 240
  };

  const overlay = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: Math.max(80, bounds.width || 320),
    height: Math.max(60, bounds.height || 240),
    minWidth: 80,
    minHeight: 60,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: true,
    movable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'sticker-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  wins.set(item.id, overlay);
  overlayItems.set(item.id, item);
  if (ignoreMouse) overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.loadFile(path.join(__dirname, 'sticker.html'));

  overlay.webContents.once('did-finish-load', () => {
    if (!overlay.isDestroyed()) {
      if (wins.get(item.id) !== overlay) return;
      const latest = overlayItems.get(item.id) || item;
      overlay.webContents.send('update', displayItem(latest));
      overlay.webContents.send('lock', !!latest.locked);
    }
  });

  const saveBounds = () => {
    if (overlay.isDestroyed() || overlay.isMinimized()) return;
    const savedEntry = settings.find(entry => entry.id === item.id);
    if (savedEntry) {
      savedEntry.bounds = overlay.getBounds();
      saveSettings();
    }
  };

  overlay.on('move', saveBounds);
  overlay.on('resize', saveBounds);
  overlay.on('closed', () => {
    if (wins.get(item.id) === overlay) {
      wins.delete(item.id);
      overlayItems.delete(item.id);
    }
  });
}

app.whenReady().then(() => {
  loadSettings();
  managerOpen();
  // Ctrl+Shift+F8 toggles click-through for every overlay.
  globalShortcut.register('CommandOrControl+Shift+F8', () => {
    ignoreMouse = !ignoreMouse;
    for (const overlay of wins.values()) {
      if (!overlay.isDestroyed()) overlay.setIgnoreMouseEvents(ignoreMouse, { forward: true });
    }
    if (manager && !manager.isDestroyed()) {
      manager.webContents.send('mouse-ignore-state', ignoreMouse);
    }
  });
  app.on('activate', managerOpen);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get', () => settings);
ipcMain.handle('mouse-ignore-state', () => ignoreMouse);

ipcMain.handle('save', (_event, value) => {
  if (!Array.isArray(value)) return false;
  settings = value
    .filter(item => item && Number.isInteger(item.id) && item.id >= 0 && item.id < 10)
    .slice(0, 10);
  saveSettings();
  return true;
});

ipcMain.handle('choose', async () => {
  if (!manager || manager.isDestroyed()) return null;
  const result = await dialog.showOpenDialog(manager, {
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'gif', 'jpg', 'jpeg', 'webp', 'bmp'] }]
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.on('open', (_event, item) => createOverlay(item));
ipcMain.on('close', (_event, id) => {
  const overlay = wins.get(id);
  if (overlay) {
    wins.delete(id);
    overlayItems.delete(id);
    if (!overlay.isDestroyed()) overlay.close();
  }
});
ipcMain.on('lock', (_event, id, locked) => {
  const overlay = wins.get(id);
  if (overlay && !overlay.isDestroyed()) overlay.webContents.send('lock', !!locked);
});
ipcMain.on('close-all', () => {
  const overlays = [...wins.values()];
  wins.clear();
  overlayItems.clear();
  for (const overlay of overlays) {
    if (!overlay.isDestroyed()) overlay.close();
  }
});
ipcMain.on('move-by', (event, dx, dy) => {
  const overlay = BrowserWindow.fromWebContents(event.sender);
  if (!overlay || overlay.isDestroyed()) return;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
  const [x, y] = overlay.getPosition();
  overlay.setPosition(x + Math.round(dx), y + Math.round(dy));
});
ipcMain.on('minimize', (_event, id) => {
  const overlay = wins.get(id);
  if (overlay && !overlay.isDestroyed()) {
    overlay.setSkipTaskbar(false);
    overlay.minimize();
  }
});
ipcMain.on('restore', (_event, id) => {
  const overlay = wins.get(id);
  if (overlay && !overlay.isDestroyed()) {
    overlay.setSkipTaskbar(true);
    if (overlay.isMinimized()) overlay.restore();
    overlay.show();
    overlay.setAlwaysOnTop(true);
  }
});

app.on('will-quit', () => globalShortcut.unregisterAll());
