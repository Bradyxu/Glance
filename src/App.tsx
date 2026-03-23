import { useState, useEffect, useCallback, useRef } from 'react';
import { marked } from 'marked';
import FloatingPanel from './components/FloatingPanel';
import { sendToAI } from './services/ai';
import type { HistoryMessage, ConversationItem, ModelId } from './types';

marked.setOptions({ breaks: true, gfm: true });

function formatTime(ts: number) {
  const d = new Date(ts);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

function renderMarkdown(text: string): string {
  const html = marked.parse(text) as string;
  return html.replace(
    /<pre><code(?:\s+class="language-(\w+)")?>([\s\S]*?)<\/code><\/pre>/g,
    (_match, lang, code) => {
      const langLabel = lang ? `<span style="position:absolute;top:6px;left:14px;font-size:10px;color:#6C7086">${lang}</span>` : '';
      return `<div class="code-block-wrapper">${langLabel}<button class="code-copy-btn" onclick="(function(btn){var code=btn.parentElement.querySelector('code');navigator.clipboard.writeText(code.textContent);btn.textContent='\\u2713';setTimeout(function(){btn.textContent='Copy'},1500)})(this)">Copy</button><pre><code>${code}</code></pre></div>`;
    }
  );
}

export default function App() {
  const [isLoading, setIsLoading] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [error, setError] = useState('');
  const [conversation, setConversation] = useState<ConversationItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [needsInput, setNeedsInput] = useState(false);
  const [expandedImage, setExpandedImage] = useState<string | null>(null);
  const [model, setModel] = useState<ModelId>('claude-haiku-4-5-20251001');
  const [showApiKeySetup, setShowApiKeySetup] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiKeySaving, setApiKeySaving] = useState(false);
  const [showProxySetup, setShowProxySetup] = useState(false);
  const [proxyInput, setProxyInput] = useState('http://127.0.0.1:7890');
  const [proxyValue, setProxyValue] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  const chatHistory = useRef<HistoryMessage[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScreenshot = useRef<string | null>(null);

  useEffect(() => {
    window.electronAPI?.getSettings().then((s) => {
      if (s.model) setModel(s.model);
      if (s.proxy) { setProxyValue(s.proxy); setProxyInput(s.proxy); } else { setProxyInput('http://127.0.0.1:7890'); }
    });
    // Listen for first-launch API key prompt
    window.electronAPI?.onNeedsApiKey?.(() => {
      setShowApiKeySetup(true);
    });
  }, []);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, 50);
  }, []);

  const processInteraction = useCallback(
    async (screenshot: string, text?: string, isNewScreenshot = true) => {
      setIsLoading(true);
      setError('');
      setNeedsInput(false);
      lastScreenshot.current = screenshot;

      const userItem: ConversationItem = {
        id: `user-${Date.now()}`, type: 'user',
        screenshot: isNewScreenshot ? screenshot : undefined,
        text: text || undefined, timestamp: Date.now(),
      };
      setConversation(prev => [...prev, userItem]);
      scrollToBottom();

      try {
        const result = await sendToAI({
          screenshotBase64: screenshot, voiceText: text,
          history: chatHistory.current, model,
        });
        if (!result) { setError('AI returned empty response'); return; }

        const aiItem: ConversationItem = {
          id: `ai-${Date.now()}`, type: 'assistant',
          response: result, timestamp: Date.now(),
        };
        setConversation(prev => [...prev, aiItem]);
        scrollToBottom();

        if (result.includes('你想做什么') || result.includes('你想在') || result.includes('补充说明')) {
          setNeedsInput(true);
          setTimeout(() => inputRef.current?.focus(), 100);
        }

        chatHistory.current = [
          ...chatHistory.current,
          { role: 'user' as const, text: text || '[截图]', screenshot, timestamp: Date.now() },
          { role: 'assistant' as const, text: result, timestamp: Date.now() },
        ].slice(-20);
      } catch (err: any) {
        setError(err?.message || String(err));
      } finally {
        setIsLoading(false);
      }
    },
    [scrollToBottom, model]
  );

  const handleSendText = useCallback(() => {
    const text = inputText.trim();
    if (!text) return;
    setInputText('');
    if (lastScreenshot.current) processInteraction(lastScreenshot.current, text, false);
  }, [inputText, processInteraction]);

  const processRef = useRef(processInteraction);
  processRef.current = processInteraction;
  const inputTextRef = useRef(inputText);
  inputTextRef.current = inputText;

  useEffect(() => {
    if (!window.electronAPI) return;
    const handleScreenshot = (base64: string) => {
      const text = inputTextRef.current.trim();
      processRef.current(base64, text || undefined);
      setInputText('');
    };
    const handleCaptureError = (err: string) => setError(`Capture failed: ${err}`);

    window.electronAPI.onScreenshotTrigger(handleScreenshot);
    window.electronAPI.onCaptureError(handleCaptureError);
    return () => {
      window.electronAPI.removeAllListeners('screenshot-trigger');
      window.electronAPI.removeAllListeners('capture-error');
    };
  }, []);

  const modelLabel = model === 'claude-sonnet-4-20250514' ? 'Sonnet' : 'Haiku';

  return (
    <FloatingPanel>
      {/* API Key / Settings Setup Overlay */}
      {showApiKeySetup && (
        <div className="absolute inset-0 z-50 flex flex-col bg-[#1E1E2E]">
          <div className="flex-1 flex flex-col justify-center px-8 py-6 animate-fade-in">
            {/* Text logo */}
            <div className="text-center mb-8">
              <h1 className="text-[24px] font-bold tracking-tight">
                <span className="text-[#89B4FA]">Glance</span>
              </h1>
              <p className="text-[14px] text-[#585B70] mt-2">
                {conversation.length > 0 ? 'Update your configuration' : 'Enter your credentials to get started'}
              </p>
            </div>

            <div className="space-y-5 w-full" style={{ minWidth: 350 }}>
              {/* API Key */}
              <div className="space-y-2">
                <label className="text-[14px] font-medium text-[#BAC2DE]">Anthropic API Key</label>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="sk-ant-api03-..."
                    className="w-full px-4 py-3 pr-12 rounded-lg bg-[#181825] border border-[#313244] text-[14px] text-[#CDD6F4] placeholder-[#45475A] focus:outline-none focus:border-[#89B4FA] transition-colors font-mono"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#585B70] hover:text-[#A6ADC8] transition-colors"
                  >
                    {showApiKey ? (
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    )}
                  </button>
                </div>
                <p className="text-[12px] text-[#45475A]">
                  From <span className="text-[#89B4FA]/60">console.anthropic.com/settings/keys</span>
                </p>
              </div>

              {/* Proxy */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <label className="text-[14px] font-medium text-[#BAC2DE]">Proxy</label>
                  <span className="text-[12px] text-[#45475A]">海外用户可清空</span>
                </div>
                <input
                  type="text"
                  value={proxyInput}
                  onChange={(e) => setProxyInput(e.target.value)}
                  placeholder="http://127.0.0.1:7890"
                  className="w-full px-4 py-3 rounded-lg bg-[#181825] border border-[#313244] text-[14px] text-[#CDD6F4] placeholder-[#45475A] focus:outline-none focus:border-[#89B4FA] transition-colors font-mono"
                />
              </div>

              {/* Get Started */}
              <button
                onClick={() => {
                  if (!apiKeyInput.trim()) return;
                  setApiKeySaving(true);
                  const proxy = proxyInput.trim();
                  const isFirstSetup = conversation.length === 0;
                  setProxyValue(proxy);
                  window.electronAPI?.setApiKey(apiKeyInput.trim()).then(() => {
                    window.electronAPI?.setSettings({ apiKey: apiKeyInput.trim(), proxy });
                    setShowApiKeySetup(false);
                    setApiKeySaving(false);
                    if (isFirstSetup) {
                      window.electronAPI?.setupComplete();
                    }
                  });
                }}
                disabled={!apiKeyInput.trim() || apiKeySaving}
                className="w-full py-3.5 rounded-lg bg-[#89B4FA] text-[#1E1E2E] text-[16px] font-bold hover:brightness-110 hover:shadow-[0_0_20px_rgba(137,180,250,0.3)] disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:hover:shadow-none transition-all duration-200 mt-3"
              >
                {apiKeySaving ? 'Saving...' : conversation.length > 0 ? 'Save' : 'Get Started'}
              </button>
              {conversation.length > 0 && (
                <button
                  onClick={() => setShowApiKeySetup(false)}
                  className="w-full py-2 rounded-lg text-[14px] text-[#585B70] hover:text-[#A6ADC8] transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Proxy Setup Overlay */}
      {showProxySetup && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#1E1E2E] backdrop-blur-sm">
          <div className="w-[340px] p-6 space-y-4 animate-fade-in">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-[#89B4FA]/20 to-[#89B4FA]/5 flex items-center justify-center border border-[#89B4FA]/10">
                <svg className="w-6 h-6 text-[#89B4FA]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5a17.92 17.92 0 01-8.716-2.247m0 0A9.015 9.015 0 003 12c0-1.605.42-3.113 1.157-4.418" />
                </svg>
              </div>
              <h2 className="text-[15px] font-semibold text-[#CDD6F4]">Proxy Settings</h2>
              <p className="text-[12px] text-[#6C7086]">Set a proxy for API requests (required in China)</p>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                value={proxyInput}
                onChange={(e) => setProxyInput(e.target.value)}
                placeholder="http://127.0.0.1:7890"
                className="w-full px-3 py-2.5 rounded-lg bg-[#313244] border border-[#45475A] text-[13px] text-[#CDD6F4] placeholder-[#6C7086] focus:outline-none focus:border-[#89B4FA] transition-colors font-mono"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const val = proxyInput.trim();
                    setProxyValue(val);
                    window.electronAPI?.setSettings({ proxy: val });
                    setShowProxySetup(false);
                  }
                }}
              />
              <button
                onClick={() => {
                  const val = proxyInput.trim();
                  setProxyValue(val);
                  window.electronAPI?.setSettings({ proxy: val });
                  setShowProxySetup(false);
                }}
                className="w-full py-2.5 rounded-lg bg-[#89B4FA] text-[#1E1E2E] text-[13px] font-semibold hover:bg-[#89B4FA]/90 transition-all"
              >
                {proxyInput.trim() ? 'Save' : 'Save (No Proxy)'}
              </button>
              {proxyValue && (
                <button
                  onClick={() => {
                    setProxyInput('');
                    setProxyValue('');
                    window.electronAPI?.setSettings({ proxy: '' });
                    setShowProxySetup(false);
                  }}
                  className="w-full py-2 rounded-lg text-[13px] text-[#F38BA8] hover:text-[#F38BA8]/80 transition-colors"
                >
                  Remove Proxy
                </button>
              )}
              <button
                onClick={() => setShowProxySetup(false)}
                className="w-full py-2 rounded-lg text-[13px] text-[#6C7086] hover:text-[#A6ADC8] transition-colors"
              >
                Cancel
              </button>
              <p className="text-[10px] text-[#45475A] text-center">
                Leave empty for direct connection (overseas users)
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Header — draggable */}
      <div
        className="relative z-20 flex items-center justify-between px-4 py-3 border-b border-[#313244]/60 bg-[#181825]"
        style={{ WebkitAppRegion: 'drag' } as any}
      >
        <div className="flex items-center gap-2.5">
          <div className={`w-2 h-2 rounded-full transition-colors duration-300 ${
            isLoading
              ? 'bg-[#89B4FA] shadow-[0_0_8px_rgba(137,180,250,0.5)]'
              : 'bg-[#A6E3A1] shadow-[0_0_6px_rgba(166,227,161,0.3)]'
          }`} />
          <span className="text-[13px] font-semibold text-[#CDD6F4] tracking-tight">Glance</span>
          {/* Clickable model selector */}
          <div className="relative" style={{ WebkitAppRegion: 'no-drag' } as any}>
            <button
              onClick={() => { console.log('[SG] model picker clicked, current:', showModelPicker); setShowModelPicker(!showModelPicker); }}
              className="text-[10px] text-[#6C7086] font-medium hover:text-[#89B4FA] transition-colors cursor-pointer flex items-center gap-0.5"
            >
              {modelLabel}
              <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
              </svg>
            </button>
            {showModelPicker && (
              <div className="absolute top-full left-0 mt-1.5 bg-[#313244] border border-[#45475A] rounded-lg shadow-[0_8px_24px_rgba(0,0,0,0.4)] overflow-hidden z-50 min-w-[140px] animate-fade-in">
                <button
                  onClick={() => { setModel('claude-haiku-4-5-20251001'); window.electronAPI?.setSettings({ model: 'claude-haiku-4-5-20251001' }); setShowModelPicker(false); }}
                  className={`w-full px-3 py-2 text-left text-[12px] transition-colors flex items-center justify-between ${
                    model === 'claude-haiku-4-5-20251001' ? 'text-[#89B4FA] bg-[#89B4FA]/10' : 'text-[#CDD6F4] hover:bg-[#45475A]'
                  }`}
                >
                  <span>Haiku</span>
                  <span className={`text-[10px] ${model === 'claude-haiku-4-5-20251001' ? 'text-[#89B4FA]/60' : 'text-[#6C7086]'}`}>Fast</span>
                </button>
                <button
                  onClick={() => { setModel('claude-sonnet-4-20250514'); window.electronAPI?.setSettings({ model: 'claude-sonnet-4-20250514' }); setShowModelPicker(false); }}
                  className={`w-full px-3 py-2 text-left text-[12px] transition-colors flex items-center justify-between ${
                    model === 'claude-sonnet-4-20250514' ? 'text-[#89B4FA] bg-[#89B4FA]/10' : 'text-[#CDD6F4] hover:bg-[#45475A]'
                  }`}
                >
                  <span>Sonnet</span>
                  <span className={`text-[10px] ${model === 'claude-sonnet-4-20250514' ? 'text-[#89B4FA]/60' : 'text-[#6C7086]'}`}>Smart</span>
                </button>
                <div className="border-t border-[#45475A]" />
                <button
                  onClick={() => { setShowModelPicker(false); setApiKeyInput(''); setProxyInput(proxyValue); setShowApiKeySetup(true); }}
                  className="w-full px-3 py-2 text-left text-[12px] text-[#A6ADC8] hover:bg-[#45475A] transition-colors flex items-center gap-2"
                >
                  <svg className="w-3 h-3 text-[#6C7086]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" />
                  </svg>
                  <span>API Key</span>
                </button>
                <button
                  onClick={() => { setShowModelPicker(false); setProxyInput(proxyValue); setShowProxySetup(true); }}
                  className="w-full px-3 py-2 text-left text-[12px] text-[#A6ADC8] hover:bg-[#45475A] transition-colors flex items-center gap-2"
                >
                  <svg className="w-3 h-3 text-[#6C7086]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5a17.92 17.92 0 01-8.716-2.247m0 0A9.015 9.015 0 003 12c0-1.605.42-3.113 1.157-4.418" />
                  </svg>
                  <span>Proxy{proxyValue ? ' ✓' : ''}</span>
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-0.5" style={{ WebkitAppRegion: 'no-drag' } as any}>
          {/* Minimize */}
          <button
            onClick={() => { console.log('[SG] minimize clicked'); window.electronAPI?.minimizeWindow(); }}
            className="p-1.5 rounded-lg text-[#6C7086] hover:text-[#A6ADC8] hover:bg-[#313244]/50 transition-all duration-150 active:scale-95"
            title="Minimize"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12h-15" />
            </svg>
          </button>
          {/* Quit */}
          <button
            onClick={() => { console.log('[SG] quit clicked'); window.electronAPI?.quitApp(); }}
            className="p-1.5 rounded-lg text-[#6C7086] hover:text-[#F38BA8] hover:bg-[#F38BA8]/10 transition-all duration-150 active:scale-95"
            title="Quit"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Content */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto" onClick={() => showModelPicker && setShowModelPicker(false)}>
          <div className="px-4 py-3">
            {/* Empty state */}
            {conversation.length === 0 && !isLoading && !error && (
              <div className="flex flex-col items-center justify-center py-14 text-center animate-fade-in">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#89B4FA]/15 to-[#89B4FA]/5 flex items-center justify-center mb-5 border border-[#89B4FA]/10">
                  <svg className="w-7 h-7 text-[#89B4FA]/50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                  </svg>
                </div>
                <p className="text-[#A6ADC8] text-[13px] font-medium mb-4">Ready to assist</p>
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 text-[12px]">
                    <kbd className="px-2 py-0.5 rounded-md bg-[#313244] text-[#6C7086] font-mono text-[11px] min-w-[90px] text-center">
                      {navigator.platform.includes('Mac') ? '\u2318' : 'Ctrl'}+Shift+G
                    </kbd>
                    <span className="text-[#6C7086]">Screenshot + AI</span>
                  </div>
                  <div className="flex items-center gap-3 text-[12px]">
                    <kbd className="px-2 py-0.5 rounded-md bg-[#313244] text-[#6C7086] font-mono text-[11px] min-w-[90px] text-center">
                      Fn \u00d7 2
                    </kbd>
                    <span className="text-[#6C7086]">Voice input</span>
                  </div>
                </div>
              </div>
            )}

            {/* Conversation */}
            <div className="space-y-4">
              {conversation.map((item, idx) => (
                <div key={item.id} className="animate-fade-in" style={{ animationDelay: `${Math.min(idx * 30, 150)}ms` }}>
                  {item.type === 'user' && (
                    <div className="space-y-2">
                      {item.screenshot && (
                        <div>
                          <div
                            className="inline-block rounded-lg overflow-hidden border border-[#313244] cursor-pointer hover:border-[#45475A] transition-all duration-200 hover:scale-[1.02] hover:shadow-[0_4px_20px_rgba(0,0,0,0.25)]"
                            onClick={() => setExpandedImage(item.screenshot!)}
                          >
                            <img
                              src={`data:image/jpeg;base64,${item.screenshot}`}
                              alt="Screenshot"
                              className="block"
                              style={{ width: 200, height: 'auto' }}
                            />
                          </div>
                          <p className="text-[10px] text-[#45475A] mt-1.5 ml-0.5">{formatTime(item.timestamp)}</p>
                        </div>
                      )}
                      {item.text && (
                        <div className="flex justify-end">
                          <div className="inline-block px-3 py-2 rounded-xl rounded-tr-sm bg-[#89B4FA]/12 border border-[#89B4FA]/15 text-[13px] text-[#89B4FA] max-w-[85%]">
                            {item.text}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {item.type === 'assistant' && item.response && (
                    <div className="mt-2">
                      <div className="h-px bg-[#313244]/50 mb-3" />
                      <div
                        className="md-content"
                        dangerouslySetInnerHTML={{ __html: renderMarkdown(item.response) }}
                      />
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="animate-fade-in space-y-2 py-2">
                  <div className="h-3 rounded-full shimmer w-3/4" />
                  <div className="h-3 rounded-full shimmer w-1/2" />
                  <div className="h-3 rounded-full shimmer w-2/3" />
                </div>
              )}

              {error && (
                <div className="animate-fade-in p-3 rounded-xl bg-[#F38BA8]/8 border border-[#F38BA8]/15 text-[#F38BA8] text-[12px] leading-relaxed">
                  {error}
                </div>
              )}
            </div>
          </div>
      </div>

      {/* Input */}
      {(
        <div className="relative z-10 px-3 py-3 border-t border-[#313244]/60 bg-[#181825]/60 backdrop-blur-xl">
          <div className="flex gap-2 items-end">
            <textarea
              ref={inputRef}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendText(); }
              }}
              placeholder="Tell me your intention..."
              rows={1}
              className={`flex-1 bg-[#313244]/40 border rounded-xl px-3.5 py-2.5 text-[13px] text-[#CDD6F4] placeholder-[#6C7086] resize-none focus:outline-none transition-all duration-200 ${
                needsInput
                  ? 'border-[#89B4FA]/30 focus:border-[#89B4FA]/50 shadow-[0_0_0_1px_rgba(137,180,250,0.1)]'
                  : 'border-[#313244] focus:border-[#45475A]'
              }`}
            />
            <button
              onClick={handleSendText}
              disabled={!inputText.trim()}
              className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-all duration-200 active:scale-90
                disabled:bg-[#313244]/30 disabled:text-[#45475A]
                bg-[#89B4FA] text-[#1E1E2E] shadow-[0_2px_10px_rgba(137,180,250,0.25)]
                hover:shadow-[0_4px_16px_rgba(137,180,250,0.4)] hover:scale-105 hover:bg-[#B4BEFE]
                disabled:shadow-none disabled:hover:scale-100 disabled:hover:bg-[#313244]/30"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5L12 3m0 0l7.5 7.5M12 3v18" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Expanded image */}
      {expandedImage && (
        <div
          className="fixed inset-0 bg-[#11111B]/90 backdrop-blur-sm flex items-center justify-center z-50 cursor-pointer animate-fade-in"
          onClick={() => setExpandedImage(null)}
        >
          <img
            src={`data:image/jpeg;base64,${expandedImage}`}
            alt="Full screenshot"
            className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}
    </FloatingPanel>
  );
}
