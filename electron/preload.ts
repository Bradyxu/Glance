import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  // Settings
  getApiKey: () => ipcRenderer.invoke('get-api-key'),
  setApiKey: (key: string) => ipcRenderer.invoke('set-api-key', key),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  setSettings: (settings: Record<string, any>) => ipcRenderer.invoke('set-settings', settings),

  // Screen capture
  captureScreen: () => ipcRenderer.invoke('capture-screen'),

  // Window control
  hideWindow: () => ipcRenderer.send('hide-window'),
  showWindow: () => ipcRenderer.send('show-window'),
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  quitApp: () => ipcRenderer.send('quit-app'),
  setupComplete: () => ipcRenderer.send('setup-complete'),

  // Manual trigger
  triggerScreenshot: () => ipcRenderer.invoke('trigger-screenshot'),

  // AI request (delegated to main process for proxy support)
  sendAIRequest: (params: { screenshotBase64: string; voiceText?: string; history: any[]; model?: string }) =>
    ipcRenderer.invoke('send-ai-request', params),



  // Events from main process
  onScreenshotTrigger: (callback: (base64: string) => void) => {
    ipcRenderer.on('screenshot-trigger', (_e: any, data: any) => callback(data));
  },
  onCaptureError: (callback: (error: string) => void) => {
    ipcRenderer.on('capture-error', (_e: any, err: any) => callback(err));
  },
  onNeedsApiKey: (callback: () => void) => {
    ipcRenderer.on('needs-api-key', () => callback());
  },

  // Cleanup
  removeAllListeners: (channel: string) => {
    ipcRenderer.removeAllListeners(channel);
  },
});
