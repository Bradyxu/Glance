export interface ElectronAPI {
  getApiKey: () => Promise<string>;
  setApiKey: (key: string) => Promise<void>;
  getSettings: () => Promise<Settings>;
  setSettings: (settings: Partial<Settings>) => Promise<void>;
  captureScreen: () => Promise<string>;
  sendAIRequest: (params: { screenshotBase64: string; voiceText?: string; history: HistoryMessage[]; model?: string }) => Promise<string>;
  triggerScreenshot: () => Promise<void>;
  hideWindow: () => void;
  showWindow: () => void;
  minimizeWindow: () => void;
  quitApp: () => void;
  setupComplete: () => void;
  onScreenshotTrigger: (callback: (base64: string) => void) => void;
  onCaptureError: (callback: (error: string) => void) => void;
  onNeedsApiKey: (callback: () => void) => void;
  removeAllListeners: (channel: string) => void;
}

export type ModelId = 'claude-haiku-4-5-20251001' | 'claude-sonnet-4-20250514';

export interface Settings {
  apiKey: string;
  proxy: string;
  launchAtLogin: boolean;
  alwaysOnTop: boolean;
  model: ModelId;
}

export interface HistoryMessage {
  role: 'user' | 'assistant';
  text: string;
  screenshot?: string;
  timestamp: number;
}

export interface ConversationItem {
  id: string;
  type: 'user' | 'assistant';
  screenshot?: string;
  text?: string;
  response?: string;
  timestamp: number;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
