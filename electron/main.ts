import { app, BrowserWindow, ipcMain, Tray, globalShortcut, dialog } from 'electron';
import * as path from 'path';
import { setupTray } from './tray';
import { captureAndCompress } from './capturer';
import { callAI, setApiKeyForClient, setProxyForClient } from './ai';
import Store from 'electron-store';
import * as dotenv from 'dotenv';

// Load .env from project root (dev mode)
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// Fix Mach port rendezvous issue on macOS
app.commandLine.appendSwitch('no-sandbox');

const store = new Store({
  defaults: {
    apiKey: '',
    proxy: '',
    launchAtLogin: false,
    alwaysOnTop: false,
    model: 'claude-haiku-4-5-20251001',
  },
});

// Set system-level proxy BEFORE app.whenReady()
const earlyProxy = (store.get('proxy') as string) || process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
if (earlyProxy) {
  app.commandLine.appendSwitch('proxy-server', earlyProxy);
  console.log('[Glance] System proxy set:', earlyProxy);
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let windowExpanded = false;

const isDev = !app.isPackaged;

function needsSetup(): boolean {
  return !(store.get('apiKey') as string) && !process.env.ANTHROPIC_API_KEY;
}

function createWindow() {
  const setup = needsSetup();
  mainWindow = new BrowserWindow({
    width: setup ? 480 : 400,
    height: setup ? 420 : 700,
    alwaysOnTop: store.get('alwaysOnTop') as boolean,
    frame: false,
    transparent: false,
    resizable: false,
    skipTaskbar: true,
    backgroundColor: '#1E1E2E',
    roundedCorners: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Position window at top-right corner
  const { screen } = require('electron');
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth } = primaryDisplay.workAreaSize;
  mainWindow.setPosition(screenWidth - (setup ? 500 : 420), 80);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function expandWindow() {
  // Window is already full size (400x700), no expand needed
}

function sendToRenderer(channel: string, ...args: any[]) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

function registerShortcuts() {
  // Cmd+Shift+G = screenshot only (silent)
  const g = globalShortcut.register('CommandOrControl+Shift+G', async () => {
    console.log('[Glance] Screenshot shortcut (G)');
    // Hide window during capture to avoid capturing ourselves
    if (mainWindow) { mainWindow.hide(); }
    await new Promise(r => setTimeout(r, 200));
    try {
      const imageBase64 = await captureAndCompress();
      console.log('[Glance] Screenshot captured, size:', Math.round(imageBase64.length / 1024), 'KB');
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.setAlwaysOnTop(true);
        mainWindow.show();
        mainWindow.focus();
        if (!store.get('alwaysOnTop')) {
          setTimeout(() => { mainWindow?.setAlwaysOnTop(false); }, 2000);
        }
      }
      expandWindow();
      sendToRenderer('screenshot-trigger', imageBase64);
    } catch (err) {
      console.error('[Glance] Capture error:', err);
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
      sendToRenderer('capture-error', String(err));
    }
  });

  console.log(`[Glance] Shortcuts: Cmd+Shift+G=${g ? 'OK' : 'FAIL'}`);
}

app.whenReady().then(() => {
  // Initialize API key and proxy from store
  const storedKey = store.get('apiKey') as string;
  if (storedKey) {
    setApiKeyForClient(storedKey);
  }
  const storedProxy = store.get('proxy') as string;
  if (storedProxy) {
    setProxyForClient(storedProxy);
  }

  createWindow();
  tray = setupTray(mainWindow!);
  registerShortcuts();

  // Check if API key is configured — if not, notify renderer to show setup
  if (!storedKey && !process.env.ANTHROPIC_API_KEY) {
    // Will be handled by renderer showing API key input
    mainWindow?.webContents.once('did-finish-load', () => {
      sendToRenderer('needs-api-key');
    });
  }

  // IPC handlers
  ipcMain.handle('get-api-key', () => store.get('apiKey') || process.env.ANTHROPIC_API_KEY || '');
  ipcMain.handle('set-api-key', (_e: any, key: string) => {
    store.set('apiKey', key);
    setApiKeyForClient(key);
  });
  ipcMain.handle('get-settings', () => ({
    apiKey: store.get('apiKey'),
    proxy: store.get('proxy'),
    launchAtLogin: store.get('launchAtLogin'),
    alwaysOnTop: store.get('alwaysOnTop'),
    model: store.get('model'),
  }));
  ipcMain.handle('set-settings', (_e: any, settings: Record<string, any>) => {
    for (const [key, value] of Object.entries(settings)) {
      store.set(key, value);
    }
    if ('launchAtLogin' in settings) {
      app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin });
    }
    if ('alwaysOnTop' in settings && mainWindow) {
      mainWindow.setAlwaysOnTop(settings.alwaysOnTop);
    }
    if ('proxy' in settings) {
      setProxyForClient(settings.proxy || '');
    }
  });
  ipcMain.handle('capture-screen', async () => {
    return await captureAndCompress();
  });
  ipcMain.handle('trigger-screenshot', async () => {
    // Manual trigger — same as shortcut
    try {
      const imageBase64 = await captureAndCompress();
      sendToRenderer('shortcut-triggered', imageBase64);
    } catch (err) {
      sendToRenderer('capture-error', String(err));
    }
  });
  ipcMain.handle('send-ai-request', async (_e: any, params: any) => {
    console.log('[Glance] AI request received, history length:', params.history?.length || 0);
    try {
      const result = await callAI(params);
      console.log('[Glance] AI response received, length:', result.length);
      return result;
    } catch (err: any) {
      console.error('[Glance] AI error:', err.message || err);
      throw new Error(err.message || String(err));
    }
  });

  ipcMain.on('hide-window', () => {
    mainWindow?.hide();
  });
  ipcMain.on('show-window', () => {
    mainWindow?.show();
  });
  ipcMain.on('minimize-window', () => {
    mainWindow?.minimize();
  });
  ipcMain.on('quit-app', () => {
    app.quit();
  });
  ipcMain.on('setup-complete', () => {
    // Resize from welcome (480x420) to main (400x700)
    if (mainWindow && !mainWindow.isDestroyed()) {
      const { screen } = require('electron');
      const primaryDisplay = screen.getPrimaryDisplay();
      const { width: screenWidth } = primaryDisplay.workAreaSize;
      mainWindow.setBounds({ x: screenWidth - 420, y: 80, width: 400, height: 700 }, true);
    }
  });

  console.log('[Glance] App ready. Press Cmd+Shift+G (tap or hold) to capture screen.');
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  } else {
    mainWindow.show();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
