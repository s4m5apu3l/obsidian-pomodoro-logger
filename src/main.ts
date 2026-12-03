import { Notice, Plugin, Vault, WorkspaceLeaf } from "obsidian";
import {
  DEFAULT_SETTINGS,
  PersistedTimerState,
  PomodoroSettings,
  SessionData,
  ThemeId,
  TimerState,
} from "./types";
import { TimerManager } from "./TimerManager";
import { LogManager, VaultAdapter } from "./LogManager";
import { NotificationManager } from "./NotificationManager";
import { SidebarView, VIEW_TYPE_POMODORO } from "./SidebarView";
import { PomodoroSettingTab } from "./SettingsTab";
import { BreathingEngine, BreathingPhase, BreathingResult } from "./BreathingEngine";
import { PluginStore } from "./PluginStore";
import { StatisticsCalculator } from "./StatisticsCalculator";
import { validateSettings } from "./validation";
import { formatClockTime, formatIsoDate } from "./timeFormat";

// Adapter to make Obsidian Vault compatible with VaultAdapter interface
class ObsidianVaultAdapter implements VaultAdapter {
  constructor(private vault: Vault) {}

  async exists(path: string): Promise<boolean> {
    return await this.vault.adapter.exists(path);
  }

  async read(path: string): Promise<string> {
    return await this.vault.adapter.read(path);
  }

  async write(path: string, data: string): Promise<void> {
    await this.vault.adapter.write(path, data);
  }

  async append(path: string, data: string): Promise<void> {
    await this.vault.adapter.append(path, data);
  }
}

const BREATHING_TONES: Record<BreathingPhase, number> = {
  idle: 0,
  inhale: 520,
  exhale: 400,
  hold: 700,
  recovery: 600,
  complete: 880,
};

export default class PomodoroPlugin extends Plugin {
  settings: PomodoroSettings = DEFAULT_SETTINGS;
  timerManager: TimerManager | null = null;
  logManager: LogManager | null = null;
  notificationManager: NotificationManager | null = null;
  breathingEngine: BreathingEngine | null = null;
  sidebarView: SidebarView | null = null;

  private store: PluginStore | null = null;
  private pendingSession: SessionData | null = null;
  private disposers: Array<() => void> = [];
  private isUnloading = false;
  private logFilePathInUse = "";
  private recoveryDone = false;

  async onload() {
    await this.loadSettings();

    this.timerManager = new TimerManager(this.settings);
    this.logManager = new LogManager(
      new ObsidianVaultAdapter(this.app.vault),
      this.settings.logFilePath,
    );
    this.logFilePathInUse = this.settings.logFilePath;
    this.notificationManager = new NotificationManager({
      soundEnabled: this.settings.soundEnabled,
    });
    this.breathingEngine = new BreathingEngine(this.settings.breathing);

    this.timerManager.onSaveState((state) => {
      void this.saveTimerState(state);
    });

    this.disposers = this.disposers ?? [];
    this.disposers.push(
      this.timerManager.onTick((remainingSeconds, totalSeconds) => {
        this.onTimerTick(remainingSeconds, totalSeconds);
      }),
      this.timerManager.onComplete((sessionData) => {
        void this.onTimerComplete(sessionData);
      }),
      this.breathingEngine.onPhaseChange((phase) => {
        this.onBreathingPhase(phase);
      }),
      this.breathingEngine.onFinish((result) => {
        void this.onBreathingFinish(result);
      }),
    );

    this.registerView(VIEW_TYPE_POMODORO, (leaf) => {
      this.sidebarView = new SidebarView(leaf, this);
      return this.sidebarView;
    });

    this.addRibbonIcon("timer", "Open Pomodoro Timer", () => {
      void this.openSidebar();
    });

    this.addCommand({
      id: "open-pomodoro-sidebar",
      name: "Open Pomodoro Timer",
      callback: () => {
        void this.openSidebar();
      },
    });

    this.addSettingTab(new PomodoroSettingTab(this.app, this));

    if (this.app.workspace) {
      this.applyStartupSidebarPreference();
    }
  }

  // Journal recovery reads and writes files, so it waits for the first sidebar open
  async recoverSessionOnce(): Promise<void> {
    if (this.recoveryDone) {
      return;
    }

    this.recoveryDone = true;
    await this.checkIncompleteSession();
  }

  async onunload() {
    this.isUnloading = true;

    this.disposers?.forEach((dispose) => dispose());
    this.disposers = [];

    if (this.timerManager) {
      const state = this.timerManager.getState();

      if (state.isRunning) {
        this.timerManager.stopInterval();

        try {
          await this.saveTimerState(state);
        } catch (error) {
          console.error("Failed to save timer state on unload:", error);
        }
      }
    }

    if (this.pendingSession) {
      try {
        await this.getStore().update({ pendingSession: this.pendingSession });
      } catch (error) {
        console.error("Failed to save pending session on unload:", error);
      }
    }

    this.breathingEngine?.stop();
    this.notificationManager?.dispose();

    this.timerManager = null;
    this.logManager = null;
    this.notificationManager = null;
    this.breathingEngine = null;
    this.sidebarView = null;
  }

  // Load settings from disk
  async loadSettings(): Promise<void> {
    try {
      const data = await this.getStore().load();
      const { settings, warnings } = validateSettings(data.settings);

      if (warnings.length > 0) {
        console.warn("Settings validation warnings:", warnings);
        new Notice(`⚠️ Settings issues detected:\n${warnings.join("\n")}`, 8000);
      }

      this.settings = settings;
      this.logFilePathInUse = settings.logFilePath;
    } catch (error) {
      console.error("Failed to load settings, using defaults", error);
      this.settings = { ...DEFAULT_SETTINGS, breathing: { ...DEFAULT_SETTINGS.breathing } };
      new Notice("⚠️ Failed to load settings, using defaults", 5000);
    }
  }

  // Save settings to disk
  async saveSettings(): Promise<void> {
    const { settings, warnings } = validateSettings(this.settings);
    this.settings = settings;

    if (warnings.length > 0) {
      console.warn("Settings validation warnings:", warnings);
      new Notice(`⚠️ Settings corrected:\n${warnings.join("\n")}`, 8000);
    }

    try {
      await this.getStore().update({ settings: this.settings });

      this.timerManager?.updateSettings(this.settings);
      this.breathingEngine?.updateSettings(this.settings.breathing);
      this.notificationManager?.updateSettings({ soundEnabled: this.settings.soundEnabled });

      if (this.settings.logFilePath !== this.logFilePathInUse) {
        this.logFilePathInUse = this.settings.logFilePath;
        this.logManager = new LogManager(
          new ObsidianVaultAdapter(this.app.vault),
          this.settings.logFilePath,
        );
        await this.refreshStatistics();
      }
    } catch (error) {
      console.error("Failed to save settings", error);
      new Notice("⚠️ Failed to save settings. Changes may not persist.", 5000);
    }
  }

  async setTheme(theme: ThemeId): Promise<void> {
    this.settings.theme = theme;
    await this.saveSettings();
    this.sidebarView?.applyTheme();
  }

  // Single place that turns the journal into UI numbers
  async refreshStatistics(): Promise<void> {
    if (!this.logManager || !this.sidebarView) {
      return;
    }

    const sessions = await this.logManager.readAllSessions();
    this.sidebarView.updateStatistics(
      StatisticsCalculator.calculate(sessions),
      StatisticsCalculator.calculateBreathing(sessions),
    );
  }

  private onTimerTick(remainingSeconds: number, totalSeconds: number): void {
    if (!this.sidebarView) {
      return;
    }

    this.sidebarView.updateTimerDisplay(remainingSeconds);
    this.sidebarView.updateProgress(remainingSeconds, totalSeconds);
  }

  private async onTimerComplete(sessionData: SessionData): Promise<void> {
    this.pendingSession = sessionData;

    try {
      if (this.logManager) {
        const result = await this.logManager.appendSession(sessionData);
        if (!result.ok) {
          console.error("Failed to log session:", result.error);
          new Notice("⚠️ Failed to save session to log. Session data may be lost.", 8000);
        }
      }

      const sessionType = sessionData.sessionType === "break" ? "break" : "work";

      if (sessionData.status === "completed") {
        this.notificationManager?.notifyTimerCompleted(sessionType);
      } else {
        this.notificationManager?.notifyTimerStopped(sessionType);
      }

      if (this.sidebarView) {
        try {
          await this.refreshStatistics();
        } catch (statsError) {
          console.error("Failed to refresh statistics", statsError);
          new Notice("⚠️ Failed to refresh statistics. Check console for details.", 5000);
        }

        if (this.timerManager) {
          this.sidebarView.updateControlButtons(this.timerManager.getState());
        }
      }

      await this.clearTimerState();
    } catch (error) {
      console.error("Failed to handle timer completion", error);
      new Notice("⚠️ Failed to complete timer session. Check console for details.", 8000);
    } finally {
      this.pendingSession = null;
    }
  }

  private onBreathingPhase(phase: BreathingPhase): void {
    if (phase === "idle" || phase === "complete") {
      return;
    }

    if (!this.settings.breathing.soundCues) {
      return;
    }

    this.notificationManager?.playBreathingCue(BREATHING_TONES[phase]);
  }

  private async onBreathingFinish(result: BreathingResult): Promise<void> {
    if (this.isUnloading) {
      return;
    }

    const minutes = Math.max(1, Math.round(result.durationSeconds / 60));
    const retentions =
      result.retentionsSeconds.length > 0 ? ` · ${result.retentionsSeconds.join("/")}s` : "";
    const session: SessionData = {
      date: formatIsoDate(result.startedAt),
      startTime: formatClockTime(result.startedAt),
      endTime: formatClockTime(result.finishedAt),
      duration: minutes,
      taskName: `breathing · ${result.roundsCompleted} rounds${retentions}`,
      status: result.status,
      sessionType: "breathing",
    };

    try {
      await this.logManager?.appendSession(session);
    } catch (error) {
      console.error("Failed to log breathing session", error);
    }

    if (result.status === "completed") {
      this.notificationManager?.notifyBreathingCompleted(result.roundsCompleted, minutes);
    }

    try {
      await this.refreshStatistics();
    } catch (error) {
      console.error("Failed to refresh statistics after breathing", error);
    }
  }

  // Activate sidebar view
  // Open the sidebar from a command or the ribbon, creating the leaf if needed
  private async openSidebar(): Promise<void> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(VIEW_TYPE_POMODORO)[0];

    if (existing) {
      workspace.revealLeaf(existing);
      return;
    }

    const leaf = this.getSidebarLeaf();
    if (!leaf) {
      new Notice("Sidebar is not available. Open a sidebar first, then run the command again.");
      return;
    }

    await leaf.setViewState({
      type: VIEW_TYPE_POMODORO,
      active: true,
    });

    try {
      leaf.setPinned(true);
    } catch (error) {
      console.warn("Pomodoro: could not pin the sidebar leaf", error);
    }

    workspace.revealLeaf(leaf);
  }

  // The plugin never opens the sidebar by itself unless the user asks for it
  private applyStartupSidebarPreference(): void {
    if (!this.settings.openOnStartup) {
      return;
    }

    const open = () => {
      const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_POMODORO)[0];
      if (leaf) {
        this.app.workspace.revealLeaf(leaf);
        return;
      }

      void this.openSidebar();
    };

    if (typeof this.app.workspace.onLayoutReady === "function") {
      this.app.workspace.onLayoutReady(open);
      return;
    }

    open();
  }

  // Obsidian throws when a split is unavailable, a failed onload disables the plugin
  private getSidebarLeaf(): WorkspaceLeaf | null {
    const order: Array<"left" | "right"> = this.settings.openInLeftSidebar
      ? ["left", "right"]
      : ["right", "left"];

    for (const side of order) {
      try {
        const leaf =
          side === "left"
            ? this.app.workspace.getLeftLeaf(false)
            : this.app.workspace.getRightLeaf(false);
        if (leaf) {
          return leaf;
        }
      } catch (error) {
        console.warn(`Pomodoro: ${side} sidebar leaf is unavailable`, error);
      }
    }

    return null;
  }

  // Check for incomplete session on startup
  private async checkIncompleteSession(): Promise<void> {
    try {
      const data = this.getStore().get();

      if (data.pendingSession) {
        try {
          await this.logManager?.appendSession(data.pendingSession);
        } catch (error) {
          console.error("Failed to log pending session:", error);
        }
        await this.getStore().removePendingSession();
      }

      const stored = data.timerState;
      if (!stored || !stored.state.isRunning) {
        return;
      }

      const hoursSinceClose = (Date.now() - stored.timestamp) / (1000 * 60 * 60);

      if (hoursSinceClose > 24) {
        const persisted = stored.state;
        const elapsedSeconds = persisted.totalSeconds - persisted.remainingSeconds;
        const incompleteSession: SessionData = {
          date: formatIsoDate(new Date(stored.timestamp)),
          startTime: persisted.startTime
            ? formatClockTime(new Date(persisted.startTime))
            : "00:00:00",
          endTime: formatClockTime(new Date(stored.timestamp)),
          duration: Math.max(1, Math.floor(elapsedSeconds / 60)),
          taskName: persisted.taskName,
          status: "incomplete",
          sessionType: persisted.sessionType,
        };

        await this.logManager?.appendSession(incompleteSession);
        await this.getStore().removeTimerState();
        return;
      }

      this.timerManager?.loadPersistedState(stored.state);
      this.timerManager?.resumeInterval();

      if (this.timerManager) {
        const remaining = this.timerManager.getRemainingTime();
        const timerState = this.timerManager.getState();

        if (this.sidebarView) {
          this.sidebarView.updateTimerDisplay(remaining);
          this.sidebarView.updateProgress(remaining, timerState.totalSeconds);
          this.sidebarView.updateControlButtons(timerState);
          this.sidebarView.updateSessionUI(timerState.sessionType, timerState.taskName);
        }

        new Notice(`🔄 Timer restored: ${timerState.taskName}`, 5000);
      }
    } catch (error) {
      console.error("Failed to check incomplete session", error);
    }
  }

  // Save timer state for recovery
  private async saveTimerState(state: TimerState | PersistedTimerState): Promise<void> {
    try {
      const serialized: PersistedTimerState = {
        ...state,
        startTime: this.toIsoString(state.startTime),
        pauseStartTime: this.toIsoString(state.pauseStartTime),
      };

      await this.getStore().update({
        timerState: { state: serialized, timestamp: Date.now() },
      });
    } catch (error) {
      console.error("Failed to save timer state", error);
      new Notice("⚠️ Failed to save timer state. Session may not be recoverable if app closes.", 5000);
    }
  }

  // Clear persisted timer state
  private async clearTimerState(): Promise<void> {
    try {
      await this.getStore().removeTimerState();
    } catch (error) {
      console.error("Failed to clear timer state", error);
    }
  }

  private toIsoString(value: Date | string | null): string | null {
    if (!value) {
      return null;
    }
    return typeof value === "string" ? value : value.toISOString();
  }

  private getStore(): PluginStore {
    if (!this.store) {
      this.store = new PluginStore({
        load: () => this.loadData(),
        save: (data) => this.saveData(data),
      });
    }
    return this.store;
  }
}
