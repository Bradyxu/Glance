import { Tray, Menu, nativeImage, BrowserWindow, app, NativeImage } from 'electron';
import * as path from 'path';

export function setupTray(mainWindow: BrowserWindow): Tray {
  // Create a simple 16x16 tray icon (template image for macOS dark/light mode)
  const iconPath = path.join(__dirname, '../assets/tray-icon.png');
  let trayIcon: NativeImage;

  try {
    trayIcon = nativeImage.createFromPath(iconPath);
    if (process.platform === 'darwin') {
      trayIcon = trayIcon.resize({ width: 18, height: 18 });
      trayIcon.setTemplateImage(true);
    }
  } catch {
    // Fallback: create a tiny colored icon
    trayIcon = nativeImage.createEmpty();
  }

  const tray = new Tray(trayIcon);
  tray.setToolTip('Glance');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Window',
      click: () => mainWindow.show(),
    },
    {
      label: 'Hide Window',
      click: () => mainWindow.hide(),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
    }
  });

  return tray;
}
