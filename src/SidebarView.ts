import { ItemView, WorkspaceLeaf, setIcon, Notice } from "obsidian";
import { BreathingStatistics, Statistics, ThemeId, TimerState, ViewMode } from "./types";
import { validateTaskName, truncateTaskName } from "./validation";
import { BreathingPanel } from "./BreathingPanel";
import { applyTheme as applyThemeToElement, THEMES } from "./ThemeManager";
import { formatSecondsClock } from "./timeFormat";
import type PomodoroPlugin from "./main";

export const VIEW_TYPE_POMODORO = "pomodoro-timer-view";

export class SidebarView extends ItemView {
  private plugin: PomodoroPlugin;
  private mode: ViewMode = "focus";

  private container: HTMLElement | null = null;
  private focusBody: HTMLElement | null = null;
  private breathingBody: HTMLElement | null = null;
  private breathingPanel: BreathingPanel | null = null;
  private modeButtons: Partial<Record<ViewMode, HTMLButtonElement>> = {};
  private themeBar: HTMLElement | null = null;
  private themeChips = new Map<ThemeId, HTMLButtonElement>();

  private timerContainer: HTMLElement | null = null;
  private sessionBadge: HTMLElement | null = null;
  private timerDisplay: HTMLElement | null = null;
  private timerTask: HTMLElement | null = null;
  private progressRing: SVGCircleElement | null = null;
  private taskSection: HTMLElement | null = null;
  private taskNameInput: HTMLInputElement | null = null;
  private startButton: HTMLButtonElement | null = null;
  private pauseButton: HTMLButtonElement | null = null;
  private resumeButton: HTMLButtonElement | null = null;
  private stopButton: HTMLButtonElement | null = null;
  private workDurationInput: HTMLInputElement | null = null;
  private breakDurationInput: HTMLInputElement | null = null;
  private soundEnabledToggle: HTMLDivElement | null = null;
  private soundEnabledState: boolean = true;
  private statisticsContainer: HTMLElement | null = null;
  private breathingStatisticsEl: HTMLElement | null = null;
  private refreshStatsButton: HTMLButtonElement | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: PomodoroPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_POMODORO;
  }

  getDisplayText(): string {
    return "Pomodoro";
  }

  getIcon(): string {
    return "timer";
  }

  async onOpen(): Promise<void> {
    this.breathingPanel?.destroy();
    this.breathingPanel = null;

    await this.plugin.recoverSessionOnce();

    const container = this.containerEl.children[1] as HTMLElement;
    container.empty();
    container.addClass("pomodoro-sidebar");
    this.container = container;

    this.applyTheme();
    this.renderHeader(container);
    this.themeBar = container.createDiv({ cls: "pmd-themes pmd-themes--hidden" });
    this.renderThemeBar(this.themeBar);

    const bodies = container.createDiv({ cls: "pmd-bodies" });
    this.focusBody = bodies.createDiv({ cls: "pmd-mode pmd-mode--focus" });
    this.breathingBody = bodies.createDiv({ cls: "pmd-mode pmd-mode--breathing" });

    this.renderTimerSection(this.focusBody);
    this.renderTaskSection(this.focusBody);
    this.renderControlsSection(this.focusBody);
    this.renderQuickActions(this.focusBody);
    this.renderSettingsSection(this.focusBody);
    this.renderBreathingSection(this.breathingBody);
    this.renderStatisticsSection(container);

    await this.refreshStatistics();
    this.syncWithTimer();

    const breathingRunning = this.plugin.breathingEngine?.getState().isRunning ?? false;
    this.setMode(breathingRunning ? "breathing" : "focus");
  }

  async onClose(): Promise<void> {
    this.breathingPanel?.destroy();
    this.breathingPanel = null;
  }

  applyTheme(): void {
    if (this.container) {
      applyThemeToElement(this.container, this.plugin.settings.theme);
    }
    this.updateThemeChips();
  }

  private renderHeader(container: Element): void {
    const header = container.createDiv({ cls: "pmd-header" });
    const modes = header.createDiv({ cls: "pmd-modes" });

    this.modeButtons.focus = this.createModeButton(modes, "focus", "focus");
    this.modeButtons.breathing = this.createModeButton(modes, "breath", "breathing");

    const themeButton = header.createEl("button", {
      cls: "pmd-theme",
      attr: { title: "Choose theme" },
    }) as HTMLButtonElement;
    setIcon(themeButton, "palette");
    themeButton.addEventListener("click", () => this.toggleThemeBar());
  }

  private renderThemeBar(container: HTMLElement): void {
    container.empty();
    this.themeChips.clear();

    THEMES.forEach((theme) => {
      const card = container.createEl("button", {
        cls: "pmd-theme-card",
        attr: {
          title: `${theme.label} theme`,
          "aria-label": `${theme.label} theme`,
          "data-pmd-theme-preview": theme.id,
        },
      }) as HTMLButtonElement;

      card.createDiv({ cls: "pmd-theme-card__dot" });
      card.createDiv({ cls: "pmd-theme-card__name", text: theme.label });

      card.addEventListener("click", () => {
        void this.selectTheme(theme.id);
      });

      this.themeChips.set(theme.id, card);
    });

    this.updateThemeChips();
  }

  private toggleThemeBar(): void {
    if (!this.themeBar) {
      return;
    }

    const isHidden = this.themeBar.classList.contains("pmd-themes--hidden");
    this.themeBar.toggleClass("pmd-themes--hidden", !isHidden);
  }

  private async selectTheme(theme: ThemeId): Promise<void> {
    await this.plugin.setTheme(theme);
    this.applyTheme();
    this.themeBar?.addClass("pmd-themes--hidden");
  }

  private updateThemeChips(): void {
    this.themeChips.forEach((card, id) => {
      const active = id === this.plugin.settings.theme;
      card.toggleClass("pmd-theme-card--active", active);
      card.setAttribute("aria-pressed", String(active));
    });
  }

  private createModeButton(
    parent: HTMLElement,
    label: string,
    mode: ViewMode,
  ): HTMLButtonElement {
    const button = parent.createEl("button", {
      text: label,
      cls: "pmd-mode-btn",
    }) as HTMLButtonElement;
    button.addEventListener("click", () => this.setMode(mode));
    return button;
  }

  private setMode(mode: ViewMode): void {
    this.mode = mode;

    if (this.focusBody && this.breathingBody) {
      this.focusBody.toggleClass("pmd-mode--hidden", mode !== "focus");
      this.breathingBody.toggleClass("pmd-mode--hidden", mode !== "breathing");
    }

    (Object.keys(this.modeButtons) as ViewMode[]).forEach((key) => {
      this.modeButtons[key]?.toggleClass("pmd-mode-btn--active", key === mode);
    });
  }

  private syncWithTimer(): void {
    if (this.plugin.timerManager) {
      const state = this.plugin.timerManager.getState();
      if (state.isRunning) {
        this.updateTimerDisplay(state.remainingSeconds);
        this.updateProgress(state.remainingSeconds, state.totalSeconds);
        this.updateControlButtons(state);
        this.updateSessionUI(state.sessionType, state.taskName);
      }
    }
  }

  private renderTimerSection(container: Element): void {
    this.timerContainer = container.createDiv({ cls: "pmd-timer" });

    this.sessionBadge = this.timerContainer.createDiv({ cls: "pmd-badge pmd-badge--work" });
    this.sessionBadge.setText("focus");

    const progressContainer = this.timerContainer.createDiv({ cls: "pmd-ring-wrap" });

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "pmd-ring");
    svg.setAttribute("width", "200");
    svg.setAttribute("height", "200");
    svg.setAttribute("viewBox", "0 0 200 200");
    progressContainer.appendChild(svg);

    const bgCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    bgCircle.setAttribute("class", "pmd-ring__bg");
    bgCircle.setAttribute("cx", "100");
    bgCircle.setAttribute("cy", "100");
    bgCircle.setAttribute("r", "90");
    svg.appendChild(bgCircle);

    const circumference = 2 * Math.PI * 90;
    this.progressRing = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    this.progressRing.setAttribute("class", "pmd-ring__fill");
    this.progressRing.setAttribute("cx", "100");
    this.progressRing.setAttribute("cy", "100");
    this.progressRing.setAttribute("r", "90");
    this.progressRing.setAttribute("stroke-dasharray", circumference.toString());
    this.progressRing.setAttribute("stroke-dashoffset", "0");
    svg.appendChild(this.progressRing);

    const overlay = progressContainer.createDiv({ cls: "pmd-ring__overlay" });
    this.timerDisplay = overlay.createDiv({ cls: "pmd-time" });
    this.timerDisplay.setText(formatSecondsClock(this.plugin.settings.workDuration * 60));

    this.timerTask = this.timerContainer.createDiv({ cls: "pmd-task-label" });
    this.timerTask.setText("ready to focus");
  }

  private renderTaskSection(container: Element): void {
    this.taskSection = container.createDiv({ cls: "pmd-section pmd-task-section" });
    this.taskSection.createEl("label", { text: "What are you working on?", cls: "pmd-label" });

    this.taskNameInput = this.taskSection.createEl("input", {
      type: "text",
      placeholder: "Enter task name...",
      cls: "pmd-input",
    }) as HTMLInputElement;

    this.taskNameInput.addEventListener("input", () => {
      if (!this.taskNameInput) {
        return;
      }

      if (this.taskNameInput.value.length > 100) {
        this.taskNameInput.value = truncateTaskName(this.taskNameInput.value);
      }

      const validation = validateTaskName(this.taskNameInput.value);
      this.taskNameInput.toggleClass("pmd-input--invalid", !validation.ok);
    });
  }

  private renderControlsSection(container: Element): void {
    const section = container.createDiv({ cls: "pmd-controls" });

    this.startButton = section.createEl("button", {
      text: "start",
      cls: "pmd-btn pmd-btn--primary",
    }) as HTMLButtonElement;

    this.pauseButton = section.createEl("button", {
      text: "pause",
      cls: "pmd-btn pmd-btn--secondary",
    }) as HTMLButtonElement;

    this.resumeButton = section.createEl("button", {
      text: "resume",
      cls: "pmd-btn pmd-btn--primary",
    }) as HTMLButtonElement;

    this.stopButton = section.createEl("button", {
      text: "stop",
      cls: "pmd-btn pmd-btn--ghost",
    }) as HTMLButtonElement;

    this.startButton.addEventListener("click", () => this.handleStart());
    this.pauseButton.addEventListener("click", () => this.handlePause());
    this.resumeButton.addEventListener("click", () => this.handleResume());
    this.stopButton.addEventListener("click", () => this.handleStop());

    this.updateControlButtons(this.plugin.timerManager?.getState() || this.getDefaultState());
  }

  private renderQuickActions(container: Element): void {
    const section = container.createDiv({ cls: "pmd-section" });

    const header = section.createDiv({ cls: "pmd-section-header" });
    header.createEl("span", { text: "quick start", cls: "pmd-label" });

    const pillsContainer = section.createDiv({ cls: "pmd-pills" });
    const durations = [25, 15, 45];

    durations.forEach((duration) => {
      const isActive = duration === this.plugin.settings.workDuration;
      const button = pillsContainer.createEl("button", {
        text: `${duration}m`,
        cls: isActive ? "pmd-pill pmd-pill--active" : "pmd-pill",
      }) as HTMLButtonElement;

      button.addEventListener("click", () => this.handleQuickDuration(duration, button));
    });
  }

  private renderSettingsSection(container: Element): void {
    const section = container.createDiv({ cls: "pmd-section" });

    const header = section.createDiv({ cls: "pmd-section-header" });
    header.createEl("span", { text: "settings", cls: "pmd-label" });

    const grid = section.createDiv({ cls: "pmd-settings-grid" });

    const workGroup = grid.createDiv({ cls: "pmd-field" });
    workGroup.createEl("label", { text: "work (min)", cls: "pmd-field__label" });
    this.workDurationInput = workGroup.createEl("input", {
      type: "number",
      value: this.plugin.settings.workDuration.toString(),
      cls: "pmd-field__input",
      attr: { min: "1", max: "120" },
    }) as HTMLInputElement;
    this.workDurationInput.addEventListener("change", () => this.handleSettingsChange());

    const breakGroup = grid.createDiv({ cls: "pmd-field" });
    breakGroup.createEl("label", { text: "break (min)", cls: "pmd-field__label" });
    this.breakDurationInput = breakGroup.createEl("input", {
      type: "number",
      value: this.plugin.settings.breakDuration.toString(),
      cls: "pmd-field__input",
      attr: { min: "1", max: "60" },
    }) as HTMLInputElement;
    this.breakDurationInput.addEventListener("change", () => this.handleSettingsChange());

    const soundGroup = section.createDiv({ cls: "pmd-toggle-row" });
    this.soundEnabledToggle = soundGroup.createDiv({ cls: "pmd-toggle" }) as HTMLDivElement;
    this.soundEnabledState = this.plugin.settings.soundEnabled;
    if (this.soundEnabledState) {
      this.soundEnabledToggle.classList.add("pmd-toggle--on");
    }
    const soundLabel = soundGroup.createEl("span", {
      text: "sound notifications",
      cls: "pmd-toggle-label",
    });

    const toggleHandler = () => {
      if (!this.soundEnabledToggle) {
        return;
      }
      this.soundEnabledState = !this.soundEnabledState;
      this.soundEnabledToggle.toggleClass("pmd-toggle--on", this.soundEnabledState);
      void this.handleSettingsChange();
    };
    this.soundEnabledToggle.addEventListener("click", toggleHandler);
    soundLabel.addEventListener("click", toggleHandler);
  }

  private renderBreathingSection(container: HTMLElement): void {
    if (!this.plugin.breathingEngine) {
      container.createDiv({ cls: "pmd-breath__hint", text: "breathing engine is not ready" });
      return;
    }

    this.breathingPanel = new BreathingPanel(container, this.plugin.breathingEngine);
  }

  private renderStatisticsSection(container: Element): void {
    const section = container.createDiv({ cls: "pmd-section pmd-section--stats" });

    const header = section.createDiv({ cls: "pmd-section-header" });
    header.createEl("span", { text: "statistics", cls: "pmd-label" });

    this.refreshStatsButton = header.createEl("button", {
      cls: "pmd-refresh",
      attr: { title: "Refresh statistics" },
    }) as HTMLButtonElement;
    setIcon(this.refreshStatsButton, "refresh-cw");
    this.refreshStatsButton.addEventListener("click", () => {
      void this.refreshStatistics();
    });

    this.statisticsContainer = section.createDiv({ cls: "pmd-stats" });
    this.breathingStatisticsEl = section.createDiv({ cls: "pmd-breath-stat" });
  }

  private getDefaultState(): TimerState {
    return {
      isRunning: false,
      isPaused: false,
      remainingSeconds: this.plugin.settings.workDuration * 60,
      totalSeconds: this.plugin.settings.workDuration * 60,
      taskName: "",
      startTime: null,
      pauseStartTime: null,
      sessionType: "work",
    };
  }

  updateTimerDisplay(remainingSeconds: number): void {
    if (!this.timerDisplay) {
      return;
    }
    this.timerDisplay.setText(formatSecondsClock(remainingSeconds));
  }

  updateProgress(remaining: number, total: number): void {
    if (!this.progressRing) {
      return;
    }

    const circumference = 2 * Math.PI * 90;
    const progress = total > 0 ? remaining / total : 1;
    const offset = circumference * (1 - progress);
    this.progressRing.style.strokeDashoffset = offset.toString();
  }

  updateSessionUI(sessionType: "work" | "break", taskName: string): void {
    if (!this.sessionBadge || !this.timerContainer || !this.timerTask) {
      return;
    }

    if (sessionType === "break") {
      this.timerContainer.classList.add("pmd-timer--break");
      this.sessionBadge.classList.remove("pmd-badge--work");
      this.sessionBadge.classList.add("pmd-badge--break");
      this.sessionBadge.setText("break");
      this.timerTask.setText("take a break");
    } else {
      this.timerContainer.classList.remove("pmd-timer--break");
      this.sessionBadge.classList.remove("pmd-badge--break");
      this.sessionBadge.classList.add("pmd-badge--work");
      this.sessionBadge.setText("focus");
      this.timerTask.setText(taskName || "ready to focus");
    }
  }

  updateControlButtons(state: TimerState): void {
    if (!this.startButton || !this.pauseButton || !this.resumeButton || !this.stopButton) {
      return;
    }

    this.setSettingsEnabled(!state.isRunning);
    this.taskSection?.toggleClass("pmd-task-section--hidden", state.isRunning);

    if (state.isRunning && !state.isPaused) {
      this.timerContainer?.classList.add("pmd-timer--running");
      this.startButton.style.display = "none";
      this.pauseButton.style.display = "flex";
      this.resumeButton.style.display = "none";
      this.stopButton.style.display = "flex";
      this.pauseButton.disabled = false;
      this.stopButton.disabled = false;
      return;
    }

    if (state.isRunning && state.isPaused) {
      this.timerContainer?.classList.remove("pmd-timer--running");
      this.startButton.style.display = "none";
      this.pauseButton.style.display = "flex";
      this.resumeButton.style.display = "flex";
      this.stopButton.style.display = "flex";
      this.pauseButton.disabled = true;
      this.resumeButton.disabled = false;
      this.stopButton.disabled = false;
      return;
    }

    this.timerContainer?.classList.remove("pmd-timer--running");
    this.startButton.style.display = "flex";
    this.pauseButton.style.display = "none";
    this.resumeButton.style.display = "none";
    this.stopButton.style.display = "none";
    this.startButton.disabled = false;
  }

  updateStatistics(stats: Statistics, breathing?: BreathingStatistics): void {
    if (!this.statisticsContainer) {
      return;
    }

    this.statisticsContainer.empty();

    const periods = [
      { key: "today", label: "today" },
      { key: "thisWeek", label: "week" },
      { key: "thisMonth", label: "month" },
    ] as const;

    periods.forEach((period) => {
      const statData = stats[period.key];
      const card = this.statisticsContainer!.createDiv({ cls: "pmd-stat" });

      card.createDiv({ cls: "pmd-stat__period", text: period.label });
      card.createDiv({ cls: "pmd-stat__value", text: statData.completedSessions.toString() });
      card.createDiv({ cls: "pmd-stat__unit", text: `${statData.totalMinutes}m` });
    });

    this.updateBreathingStatistics(breathing);
  }

  private updateBreathingStatistics(breathing?: BreathingStatistics): void {
    if (!this.breathingStatisticsEl) {
      return;
    }

    if (!breathing) {
      this.breathingStatisticsEl.setText("");
      return;
    }

    const { today, thisWeek, thisMonth } = breathing;
    this.breathingStatisticsEl.setText(
      `breath: ${today.completedSessions} today · ${thisWeek.completedSessions} week · ${thisMonth.completedSessions} month`,
    );
  }

  private setSettingsEnabled(enabled: boolean): void {
    this.workDurationInput && (this.workDurationInput.disabled = !enabled);
    this.breakDurationInput && (this.breakDurationInput.disabled = !enabled);
  }

  private async refreshStatistics(): Promise<void> {
    this.refreshStatsButton?.classList.add("pmd-refresh--spinning");

    try {
      await this.plugin.refreshStatistics();
    } catch (error) {
      console.error("Failed to refresh statistics", error);
      this.updateStatistics({
        today: { completedSessions: 0, totalMinutes: 0 },
        thisWeek: { completedSessions: 0, totalMinutes: 0 },
        thisMonth: { completedSessions: 0, totalMinutes: 0 },
      });
    } finally {
      setTimeout(() => this.refreshStatsButton?.classList.remove("pmd-refresh--spinning"), 500);
    }
  }

  private async handleQuickDuration(duration: number, button: HTMLButtonElement): Promise<void> {
    this.plugin.settings.workDuration = duration;
    if (this.workDurationInput) {
      this.workDurationInput.value = duration.toString();
    }

    await this.plugin.saveSettings();

    this.focusBody
      ?.querySelectorAll(".pmd-pill")
      .forEach((pill) => pill.classList.remove("pmd-pill--active"));
    button.classList.add("pmd-pill--active");

    if (!this.plugin.timerManager?.getState().isRunning) {
      this.updateTimerDisplay(duration * 60);
      this.updateProgress(duration * 60, duration * 60);
    }
  }

  private handleStart(): void {
    if (!this.taskNameInput || !this.plugin.timerManager) {
      return;
    }

    const taskName = this.taskNameInput.value;
    const validation = validateTaskName(taskName);

    if (!validation.ok) {
      new Notice(`⚠️ ${validation.error.message}`, 3000);
      this.taskNameInput.addClass("pmd-input--invalid");
      return;
    }

    const result = this.plugin.timerManager.start(taskName, "work");

    if (!result.ok) {
      new Notice(`⚠️ ${result.error.message}`, 3000);
      return;
    }

    this.plugin.notificationManager?.notifyTimerStarted(
      taskName.trim(),
      this.plugin.settings.workDuration,
    );

    const state = this.plugin.timerManager.getState();
    this.updateControlButtons(state);
    this.updateTimerDisplay(state.remainingSeconds);
    this.updateProgress(state.remainingSeconds, state.totalSeconds);
    this.updateSessionUI(state.sessionType, taskName);
  }

  private handlePause(): void {
    if (!this.plugin.timerManager) {
      return;
    }

    this.plugin.timerManager.pause();
    this.plugin.notificationManager?.notifyTimerPaused(
      this.plugin.timerManager.getRemainingTime(),
    );

    const state = this.plugin.timerManager.getState();
    this.updateControlButtons(state);
    this.timerContainer?.classList.remove("pmd-timer--running");
  }

  private handleResume(): void {
    if (!this.plugin.timerManager) {
      return;
    }

    this.plugin.timerManager.resume();

    const state = this.plugin.timerManager.getState();
    this.updateControlButtons(state);
    this.timerContainer?.classList.add("pmd-timer--running");
  }

  private handleStop(): void {
    if (!this.plugin.timerManager) {
      return;
    }

    this.plugin.timerManager.stop();

    if (this.taskNameInput) {
      this.taskNameInput.value = "";
      this.taskNameInput.removeClass("pmd-input--invalid");
    }

    const state = this.plugin.timerManager.getState();
    const defaultState = this.getDefaultState();
    this.updateControlButtons(state);
    this.updateTimerDisplay(defaultState.remainingSeconds);
    this.updateProgress(defaultState.remainingSeconds, defaultState.totalSeconds);
    this.updateSessionUI("work", "");
    this.timerContainer?.classList.remove("pmd-timer--running", "pmd-timer--break");
  }

  private async handleSettingsChange(): Promise<void> {
    if (!this.workDurationInput || !this.breakDurationInput) {
      return;
    }

    const workDuration = parseInt(this.workDurationInput.value, 10);
    const breakDuration = parseInt(this.breakDurationInput.value, 10);

    if (isNaN(workDuration) || workDuration <= 0 || workDuration > 120) {
      new Notice("⚠️ Work: 1-120 min", 3000);
      this.workDurationInput.value = this.plugin.settings.workDuration.toString();
      return;
    }

    if (isNaN(breakDuration) || breakDuration <= 0 || breakDuration > 60) {
      new Notice("⚠️ Break: 1-60 min", 3000);
      this.breakDurationInput.value = this.plugin.settings.breakDuration.toString();
      return;
    }

    this.plugin.settings.workDuration = workDuration;
    this.plugin.settings.breakDuration = breakDuration;
    this.plugin.settings.soundEnabled = this.soundEnabledState;

    await this.plugin.saveSettings();

    if (!this.plugin.timerManager?.getState().isRunning) {
      const defaultState = this.getDefaultState();
      this.updateTimerDisplay(defaultState.remainingSeconds);
      this.updateProgress(defaultState.remainingSeconds, defaultState.totalSeconds);
    }
  }
}
