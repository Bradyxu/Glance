import { useState, useEffect } from 'react';
import type { ModelId } from '../types';

interface Props {
  onClose: () => void;
}

const MODELS: { id: ModelId; label: string; desc: string }[] = [
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku', desc: 'Fast' },
  { id: 'claude-sonnet-4-20250514', label: 'Sonnet', desc: 'Smart' },
];

function Toggle({ active, onChange }: { active: boolean; onChange: () => void }) {
  return (
    <div onClick={onChange} className={`toggle-track ${active ? 'active' : 'inactive'}`}>
      <div className="toggle-thumb" />
    </div>
  );
}

export default function Settings({ onClose }: Props) {
  const [launchAtLogin, setLaunchAtLogin] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [model, setModel] = useState<ModelId>('claude-haiku-4-5-20251001');

  useEffect(() => {
    window.electronAPI?.getSettings().then((settings) => {
      setLaunchAtLogin(settings.launchAtLogin);
      setAlwaysOnTop(settings.alwaysOnTop ?? false);
      setModel(settings.model || 'claude-haiku-4-5-20251001');
    });
  }, []);

  const save = (updates: Record<string, any>) => {
    window.electronAPI?.setSettings(updates);
  };

  return (
    <div className="drawer-enter flex flex-col h-full">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-sm font-semibold text-[#CDD6F4] tracking-wide">Settings</h2>
        <button
          onClick={onClose}
          className="p-1 rounded-md text-[#6C7086] hover:text-[#A6ADC8] hover:bg-[#313244] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="space-y-5 flex-1">
        {/* Model */}
        <div className="space-y-2.5">
          <label className="text-[11px] font-medium text-[#6C7086] uppercase tracking-widest">Model</label>
          <div className="segmented-control">
            {MODELS.map((m) => (
              <button
                key={m.id}
                className={`segment-btn ${model === m.id ? 'active' : ''}`}
                onClick={() => { setModel(m.id); save({ model: m.id }); }}
              >
                <div className="font-medium">{m.label}</div>
                <div className={`text-[10px] mt-0.5 ${model === m.id ? 'text-[#1E1E2E]/70' : 'text-[#6C7086]'}`}>
                  {m.desc}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div className="space-y-3">
          <label className="text-[11px] font-medium text-[#6C7086] uppercase tracking-widest">Preferences</label>
          <div className="flex items-center justify-between py-1">
            <span className="text-[13px] text-[#BAC2DE]">Always on top</span>
            <Toggle active={alwaysOnTop} onChange={() => { const v = !alwaysOnTop; setAlwaysOnTop(v); save({ alwaysOnTop: v }); }} />
          </div>
          <div className="h-px bg-[#313244]" />
          <div className="flex items-center justify-between py-1">
            <span className="text-[13px] text-[#BAC2DE]">Launch at login</span>
            <Toggle active={launchAtLogin} onChange={() => { const v = !launchAtLogin; setLaunchAtLogin(v); save({ launchAtLogin: v }); }} />
          </div>
        </div>

        {/* Shortcuts */}
        <div className="space-y-2.5">
          <label className="text-[11px] font-medium text-[#6C7086] uppercase tracking-widest">Shortcuts</label>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-[#A6ADC8]">Screenshot</span>
              <kbd className="px-2 py-0.5 rounded-md bg-[#313244] text-[11px] text-[#6C7086] font-mono">
                {navigator.platform.includes('Mac') ? '\u2318' : 'Ctrl'}+Shift+G
              </kbd>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-[#A6ADC8]">Voice input</span>
              <kbd className="px-2 py-0.5 rounded-md bg-[#313244] text-[11px] text-[#6C7086] font-mono">Fn \u00d7 2</kbd>
            </div>
          </div>
        </div>

        {/* API */}
        <div className="space-y-2.5">
          <label className="text-[11px] font-medium text-[#6C7086] uppercase tracking-widest">API</label>
          <div className="px-3 py-2 rounded-lg bg-[#313244]/50 text-[12px] text-[#6C7086]">
            Anthropic API (configured in .env)
          </div>
        </div>
      </div>

      <div className="pt-4 mt-auto border-t border-[#313244]">
        <p className="text-[10px] text-[#45475A] text-center">
          Using {MODELS.find(m => m.id === model)?.label || 'Haiku'}
        </p>
      </div>
    </div>
  );
}
