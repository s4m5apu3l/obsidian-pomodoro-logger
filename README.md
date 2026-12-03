# Pomodoro Logger for Obsidian

A beautiful Pomodoro timer plugin with session logging, statistics, notifications, six sidebar themes and a Wim Hof breathing mode. Track your focus sessions and analyze productivity.

![Pomodoro Logger](pomodor-screen.png)

## Features

- 🎯 Beautiful sidebar timer with progress ring
- ⏯️ Start/Pause/Resume/Stop controls
- 📝 Task name input with validation
- ⚙️ Configurable work (1-120 min) and break (1-60 min) durations
- 🌬️ Wim Hof breathing mode: 30 deep breaths, retention hold, 15 s recovery breath, 3 rounds, optional progressive rounds (30/40/50)
- 🎨 Theme picker with six swatches: carbon, light, sand, terminal, ocean, plum
- 🌙 Quiet startup: the plugin never opens a panel by itself; the timer tab opens in the left sidebar, pinned, from the ribbon icon or the command
- 📊 Statistics - today, this week, this month, plus breathing sessions
- 📋 Session log in Markdown table format with a session type column and retention times
- 🔔 Visual notifications and optional sound alerts
- 💾 Auto-save timer state - resumes after app restart

## Installation

### From Obsidian (recommended)
1. Open **Settings** → **Community plugins**
2. Disable Safe mode
3. Search for "Pomodoro Logger"
4. Install and enable

### Manual
1. Clone this repo
2. Run `npm install && npm run build`
3. Copy `dist/main.js`, `dist/manifest.json`, and `dist/styles.css` to your vault's `.obsidian/plugins/obsidian-pomodoro-logger/` folder

## Usage

1. Click the timer icon in the sidebar or run "Open Pomodoro Timer" command
2. Enter a task name
3. Click **start** to begin focusing
4. Take breaks when the timer completes
5. View your statistics and session history
6. Switch to **breath** for a Wim Hof round, or click the palette button to pick a theme
7. Practice seated or lying down, never in or near water and never while driving

Breathing settings (breaths per round, progressive rounds, rounds, pace, retention limit, recovery, cues) live in **Settings → Pomodoro Logger**. Startup behaviour is there too: the sidebar stays closed until you open it, unless "Open sidebar on startup" is on.

## Session Log

Sessions are saved to `pomodoro-log.md` in your vault root:

| Date | Start Time | End Time | Duration | Task | Status | Type |
|------|------------|----------|----------|------|--------|------|
| 2024-01-15 | 09:00:00 | 09:25:00 | 25 | Writing | completed | work |
| 2024-01-15 | 09:30:00 | 09:35:00 | 5 | Break | completed | break |
| 2024-01-15 | 09:40:00 | 09:46:00 | 6 | breathing · 3 rounds · 45/52/60s | completed | breathing |

Older logs without the `Type` column keep working: those rows count as work sessions, and the header is upgraded on the next write.

## Development

- `npm run dev` watches and rebuilds into `dist/`
- `npm run build` type-checks and builds into `dist/`
- `npm test` runs Jest

## License

MIT
