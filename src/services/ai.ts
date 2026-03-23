import type { HistoryMessage } from '../types';

interface AIRequestParams {
  screenshotBase64: string;
  voiceText?: string;
  history: HistoryMessage[];
  model?: string;
}

export async function sendToAI({
  screenshotBase64,
  voiceText,
  history,
  model,
}: AIRequestParams): Promise<string> {
  return window.electronAPI.sendAIRequest({
    screenshotBase64,
    voiceText,
    history: history.slice(-20),
    model,
  });
}
