# AGENTS.md

## Project

Obsidian plugin (id: `obsidian-pomodoro-logger`, package name `obsidian-enhanced-pomodoro-timer` — names differ). Bundled via esbuild into `dist/main.js` + `dist/styles.css` + `dist/manifest.json` that users drop into their vault's `.obsidian/plugins/` folder.

## Commands

- `npm run dev` — watch mode, auto-rebuild on changes (outputs to `dist/`)
- `npm run build` — type-checks (`tsc -noEmit -skipLibCheck`) then production bundle to `dist/`
- `npm test` — Jest with ts-jest, jsdom environment
- `npm run test:watch` — Jest watch mode

No linter, formatter, CI, or pre-commit hooks configured.

## Architecture

All source lives in `src/`. Single entrypoint: `src/main.ts`.

| File | Role |
|------|------|
| `src/main.ts` | Plugin class (`PomodoroPlugin`), wires managers, `ObsidianVaultAdapter`, theme and breathing wiring |
| `src/TimerManager.ts` | Timer state machine (start/pause/resume/stop), Date-based accuracy |
| `src/BreathingEngine.ts` | Wim Hof phase machine: inhale, exhale, hold, recovery, rounds |
| `src/BreathingPanel.ts` | DOM panel for the breathing mode, subscribes to the engine |
| `src/PluginStore.ts` | Single owner of `data.json`: settings, timer state and pending session in one snapshot |
| `src/LogManager.ts` | Reads/appends `pomodoro-log.md` via `VaultAdapter`, migrates the legacy header |
| `src/LogParser.ts` | Markdown table ↔ `SessionData`, escapes `\|` and newlines, 6 or 7 columns |
| `src/NotificationManager.ts` | Obsidian notices + sound cues through `SoundPlayer` |
| `src/SoundPlayer.ts` | One lazily created `AudioContext` per plugin, tone/chime helpers |
| `src/StatisticsCalculator.ts` | Aggregates focus and breathing stats (static), week starts Monday |
| `src/SidebarView.ts` | Obsidian ItemView, focus and breathing modes, theme button, quick-start pills |
| `src/SettingsTab.ts` | Plugin settings tab: durations, sound, theme, breathing, log path |
| `src/ThemeManager.ts` | Theme ids, `nextTheme`, `applyTheme` via `data-pmd-theme` |
| `src/timeFormat.ts` | `YYYY-MM-DD`, `HH:MM:SS` and `m:ss` helpers |
| `src/validation.ts` | `validateTaskName`, `validateSettings`, `truncateTaskName`, `Result<T,E>` |
| `src/types.ts` | Core interfaces + `DEFAULT_SETTINGS`, `DEFAULT_BREATHING`, `PeriodStats` |

## Build quirks

- esbuild bundles `src/main.ts` → `dist/main.js` (CJS format); externals include `obsidian`, `electron`, all `@codemirror/*`, all `@lezer/*`, and Node builtins
- esbuild plugin copies `src/styles.css` → `dist/styles.css` and `manifest.json` → `dist/manifest.json` on every rebuild end
- **`dist/` is gitignored** — never edit generated files directly; `npm run build` / `npm run dev` creates them
- `data.json` is gitignored — runtime plugin state (settings, timer state, pending session)
- `manifest.json` stays in root (source of truth); copied to `dist/` during build
- Dev builds: inline sourcemaps; production builds: no sourcemaps
- TypeScript target is ES6 but esbuild target is `es2018` (standard Obsidian plugin template)
- `tsconfig.json` has `noImplicitAny` and `strictNullChecks` enabled

## Non-obvious patterns

- **One store for data.json** — `PluginStore` keeps the whole snapshot in memory and writes it as a unit. Never call `saveData({ settings })` from a manager; a partial object would erase `timerState` and `pendingSession`
- **Timer accuracy** — `window.setInterval(1000ms)` only drives UI ticks; actual remaining time is `Date.now() - startTime`
- **Timer state persistence** — saved on start, pause, resume, every 30 ticks and on unload; states older than 24h are logged as incomplete; `startTime` serializes as ISO string
- **VaultAdapter abstraction** — `LogManager` depends on a `VaultAdapter` (exists/read/write/append); `main.ts` implements it over the vault
- **Log writes** — append through `adapter.append`; the file is read once per `LogManager` instance only to migrate a legacy 6-column header
- **Theming** — CSS variables live on `.pomodoro-sidebar`; each theme overrides them under `[data-pmd-theme="<id>"]`; `ThemeManager.applyTheme` sets the attribute; the sidebar palette button expands a six-chip picker (`.pmd-theme-chip[data-pmd-theme-preview]`)
- **Quiet startup** — `openOnStartup` defaults to false; the plugin never creates or closes sidebar leaves on load, it only reveals an existing one or opens one when the setting is on. Journal recovery (`recoverSessionOnce`) runs on the first sidebar open
- **Sidebar placement** — `openInLeftSidebar` defaults to true; `openSidebar` asks `getLeftLeaf` then falls back to `getRightLeaf`, both wrapped in try/catch, and pins the new leaf with `setPinned(true)`
- **Breathing** — engine is independent of the view, so a session survives closing the sidebar; the plugin logs the session on finish (with retention seconds) and plays phase cues when `soundCues` is on. `progressiveBreaths` adds ten breaths per round
- **DOM helpers** — plugin code uses Obsidian's `createEl`/`setText`/`toggleClass`; jsdom tests shim them in `src/__tests__/SidebarView.test.ts`

## Testing

- Jest with `ts-jest` preset, `jsdom` environment
- Tests go in `src/__tests__/` — one file per module
- `obsidian` module is mocked via `src/__mocks__/obsidian.ts` (jest `moduleNameMapper`), including `PluginSettingTab` and `Setting`
- AudioContext is mocked via `src/__mocks__/audioContext.ts` (jest `setupFilesAfterEnv`); `SoundPlayer.test.ts` installs its own mock with `close`
- Property-based tests use `fast-check` — shared arbitraries in `src/__test_helpers__/test-arbitraries.ts`
- PBT config: 100 runs minimum (`DEFAULT_PBT_CONFIG`)
- Coverage thresholds enforced: 80% branches/functions/lines/statements (with `--coverage`)
- Run a single test: `npx jest src/__tests__/TimerManager.test.ts`

## Spec reference

`.kiro/specs/enhanced-pomodoro-timer/` contains `requirements.md`, `design.md`, `tasks.md` — written in Russian, defines 20 formal correctness properties and implementation checklist for the Pomodoro core. Themes and breathing are outside that spec.
