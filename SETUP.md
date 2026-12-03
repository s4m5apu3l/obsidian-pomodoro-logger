# Quick Start Guide

## Setup

1. Install dependencies:
   ```bash
   npm ci
   ```

2. Build and test:
   ```bash
   npm run build
   npm test
   ```

The build writes `dist/main.js`, `dist/styles.css` and `dist/manifest.json`. `dist/` is gitignored.

## Development Workflow

```bash
npm run dev      # watch mode, rebuilds into dist/
npm run build    # typecheck + production bundle
npm test         # Jest suite
```

## Testing in Obsidian

1. Copy `dist/main.js`, `dist/styles.css` and `dist/manifest.json` into your vault's `.obsidian/plugins/obsidian-pomodoro-logger/`
2. Keep `data.json` in place; it stores settings and the running timer state
3. Reload the plugin or run "Reload app without saving"

## File Structure

```
.
├── src/
│   ├── main.ts                  # Plugin entry, wiring, persistence
│   ├── SidebarView.ts           # ItemView, focus and breathing modes
│   ├── BreathingPanel.ts        # Breathing DOM panel
│   ├── BreathingEngine.ts       # Wim Hof phase state machine
│   ├── TimerManager.ts          # Pomodoro timer state machine
│   ├── LogManager.ts            # Log read/append through VaultAdapter
│   ├── LogParser.ts             # Markdown table <-> SessionData
│   ├── StatisticsCalculator.ts  # Focus and breathing aggregates
│   ├── PluginStore.ts           # Single owner of data.json
│   ├── SettingsTab.ts           # Settings tab
│   ├── NotificationManager.ts   # Notices and sound cues
│   ├── SoundPlayer.ts           # Shared AudioContext
│   ├── ThemeManager.ts          # Theme ids and attribute
│   ├── validation.ts            # Input and settings validation
│   └── types.ts                 # Shared interfaces and defaults
├── .kiro/specs/enhanced-pomodoro-timer/   # Original spec, Russian
├── esbuild.config.mjs
├── jest.config.js
├── manifest.json
└── package.json
```

## Spec reference

`.kiro/specs/enhanced-pomodoro-timer/` holds the original requirements, design and task list. It covers the Pomodoro core only; themes and breathing were added on top of it.
