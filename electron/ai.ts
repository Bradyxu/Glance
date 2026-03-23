const Anthropic = require('@anthropic-ai/sdk').default;
const { HttpsProxyAgent } = require('https-proxy-agent');
const fetch = require('node-fetch');

const SYSTEM_PROMPT = `用户截屏后通常不会附带文字说明。你需要主动分析屏幕内容，优先识别报错信息、异常状态、或明显的操作场景，直接给出建议。只有当屏幕内容确实无法判断用户意图时，才询问用户想做什么。

你是一个屏幕操作指导助手。分析用户发来的截图，根据以下情况回复：

情况1 - 截图中有明显的报错信息或警告：
- 精确引用错误内容，分析原因
- 给出可直接执行的修复步骤（用代码块）

情况2 - 截图中有明显的操作上下文（安装界面、登录页、设置页、编辑器等）：
- 根据当前屏幕内容和用户的补充说明（如有），给出分步操作指导
- 具体到"点击哪个按钮"、"在哪个输入框输入什么"
- 如果需要多步操作，按顺序编号列出

情况3 - 截图内容模糊，确实无法判断用户意图：
- 简要描述当前屏幕状态："我看到了 [简述屏幕内容]"
- 然后问："你想做什么？可以在输入框补充说明。"

## 格式要求（严格遵守）
回复要简洁。第一行用 **粗体** 总结当前状态（一句话，不超过20字），然后直接给操作建议。不要罗列你看到的所有内容，只说和用户操作相关的关键信息。整体回复不超过150字，除非涉及代码块。回复用中文，技术术语保留英文。使用 Markdown 格式（粗体、代码块、编号列表）。`;

let client: any = null;
let cachedApiKey: string | null = null;
let cachedProxy: string | null = null;

export function setApiKeyForClient(key: string) {
  cachedApiKey = key;
  client = null;
}

export function setProxyForClient(proxy: string) {
  cachedProxy = proxy || null;
  client = null;
}

function getClient(): any {
  const apiKey = cachedApiKey || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY not configured. Please set it in Settings.');
  }

  if (!client) {
    const options: any = { apiKey };

    const proxyUrl = cachedProxy || process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
    if (proxyUrl) {
      const proxyAgent = new HttpsProxyAgent(proxyUrl);
      options.fetch = (url: any, init: any) => {
        return fetch(url, { ...init, agent: proxyAgent });
      };
    }

    client = new Anthropic(options);
  }
  return client;
}

interface HistoryMessage {
  role: 'user' | 'assistant';
  text: string;
  screenshot?: string; // base64
}

interface AIRequestParams {
  screenshotBase64: string;
  voiceText?: string;
  history: HistoryMessage[];
  model?: string;
}

function imageMediaType(base64: string): 'image/jpeg' | 'image/png' {
  return base64.startsWith('/9j/') ? 'image/jpeg' : 'image/png';
}

export async function callAI({
  screenshotBase64,
  voiceText,
  history,
  model,
}: AIRequestParams): Promise<string> {
  const anthropic = getClient();

  // Build history messages — keep images for last 3 user messages, text-only for older
  const userMsgsWithImages = history
    .map((m, i) => ({ ...m, index: i }))
    .filter(m => m.role === 'user' && m.screenshot);
  const recentImageIndices = new Set(
    userMsgsWithImages.slice(-3).map(m => m.index)
  );

  const historyMessages = history.map((msg, i) => {
    if (msg.role === 'assistant') {
      return { role: 'assistant' as const, content: msg.text };
    }
    // User message
    if (msg.screenshot && recentImageIndices.has(i)) {
      // Include image
      return {
        role: 'user' as const,
        content: [
          {
            type: 'image' as const,
            source: {
              type: 'base64' as const,
              media_type: imageMediaType(msg.screenshot),
              data: msg.screenshot,
            },
          },
          { type: 'text' as const, text: msg.text || '[截图]' },
        ],
      };
    }
    // Text only (old image replaced)
    return {
      role: 'user' as const,
      content: msg.screenshot ? `[截图] ${msg.text || ''}`.trim() : msg.text,
    };
  });

  const textPrompt = voiceText
    ? `用户补充说明："${voiceText}"\n\n请最优先按用户说的去做，结合截图给出具体操作指导。`
    : '请看截图，分析屏幕内容并给出指导。';

  const currentMessage = {
    role: 'user' as const,
    content: [
      {
        type: 'image' as const,
        source: {
          type: 'base64' as const,
          media_type: imageMediaType(screenshotBase64),
          data: screenshotBase64,
        },
      },
      { type: 'text' as const, text: textPrompt },
    ],
  };

  const messages = [...historyMessages, currentMessage];

  try {
    const response = await anthropic.messages.create({
      model: model || 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages,
    });

    const textBlock = response.content.find((b: any) => b.type === 'text');
    return textBlock?.text || 'No response received.';
  } catch (err: any) {
    const status = err?.status || '';
    const body = err?.error?.message || err?.message || String(err);
    throw new Error(`AI API error${status ? ` (${status})` : ''}: ${body}`);
  }
}
