# Glance

**AI-Powered Screen Guide. One screenshot, instant guidance.**

<!-- Replace with actual recording -->
![Demo](docs/demo.gif)

Press `Cmd+Shift+G` to capture your screen. Glance sends the screenshot to Claude and returns actionable step-by-step guidance — error fixes, UI navigation, setup instructions — in seconds.

## Features

- **Screenshot Analysis** — Capture any screen with one shortcut, get instant AI analysis
- **Voice Input** — Double-tap `Fn` to use macOS Dictation for follow-up questions
- **Conversation History** — Multi-turn chat with context from previous screenshots
- **Model Switching** — Toggle between Claude Haiku (fast) and Sonnet (smart) from the title bar
- **Proxy Support** — Built-in proxy configuration for users in China

## Quick Start

```bash
git clone https://github.com/yourusername/glance.git
cd glance
npm install
cp .env.example .env
# Edit .env and add your Anthropic API key
npm start
```

Get your API key at [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys).

## Download

Pre-built macOS app (Apple Silicon): see [Releases](https://github.com/yourusername/glance/releases).

1. Download `Glance-1.0.0-arm64.dmg`
2. Drag **Glance** to **Applications**
3. Right-click → **Open** (first launch only, bypasses Gatekeeper)

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd + Shift + G` | Capture screen and analyze |
| `Fn × 2` | macOS Dictation (voice input) |

## Proxy for China Users / 中国用户代理设置

Glance supports HTTP proxy for accessing the Anthropic API from China.

**Packaged app (.dmg):** Enter your proxy address (e.g. `http://127.0.0.1:7890`) on the welcome screen, or update it later from the dropdown menu.

**Development mode:** Set environment variables:

```bash
export HTTPS_PROXY=http://127.0.0.1:7890
npm start
```

中国用户需要配置代理才能访问 Anthropic API。在首次启动的设置页面填写代理地址（如 `http://127.0.0.1:7890`），或稍后在标题栏下拉菜单中修改。

## Built With

- [Electron](https://www.electronjs.org/) — Cross-platform desktop app
- [React](https://react.dev/) + TypeScript
- [Anthropic Claude API](https://docs.anthropic.com/) — Haiku & Sonnet models
- [Catppuccin Mocha](https://catppuccin.com/) — Color theme

## License

[MIT](LICENSE)

## About

Glance is an AI-powered screen guide built with Electron and Claude Haiku. Take a screenshot, get instant AI-powered guidance and analysis.

### Tech Stack
- Electron + TypeScript
- Claude Haiku API (Anthropic)
- Tailwind CSS + Vite

### License
MIT
