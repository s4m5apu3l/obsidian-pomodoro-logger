import {
  PersistedTimerState,
  PomodoroSettings,
  SessionData,
  TimerSessionType,
  TimerState,
} from "./types";
import { Result, ValidationError, validateTaskName } from "./validation";
import { formatClockTime, formatIsoDate } from "./timeFormat";

export class TimerManager {
  private state: TimerState;
  private intervalId: number | null = null;
  private settings: PomodoroSettings;
  private tickCallbacks: Array<(remainingSeconds: number, totalSeconds: number) => void> = [];
  private completeCallbacks: Array<(sessionData: SessionData) => void> = [];
  private saveStateCallback: ((state: PersistedTimerState) => void) | null = null;

  constructor(settings: PomodoroSettings) {
    this.settings = settings;
    this.state = this.createIdleState();
  }

  start(taskName: string, sessionType: TimerSessionType = "work"): Result<void, ValidationError> {
    const validation = validateTaskName(taskName);
    if (!validation.ok) {
      return validation;
    }

    if (this.state.isRunning) {
      return { ok: false, error: new ValidationError("Timer is already running") };
    }

    const duration =
      sessionType === "work" ? this.settings.workDuration : this.settings.breakDuration;

    this.state = {
      isRunning: true,
      isPaused: false,
      remainingSeconds: duration * 60,
      totalSeconds: duration * 60,
      taskName: taskName.trim(),
      startTime: new Date(),
      pauseStartTime: null,
      sessionType,
    };

    this.startInterval();
    this.emitSaveState();

    return { ok: true, value: undefined };
  }

  pause(): void {
    if (!this.state.isRunning || this.state.isPaused) {
      console.warn("Cannot pause: timer is not running or already paused");
      return;
    }

    this.state.isPaused = true;
    this.state.pauseStartTime = new Date();
    this.stopInterval();
    this.emitSaveState();
  }

  resume(): void {
    if (!this.state.isRunning || !this.state.isPaused) {
      console.warn("Cannot resume: timer is not running or not paused");
      return;
    }

    if (this.state.pauseStartTime && this.state.startTime) {
      const pauseDuration = Date.now() - this.state.pauseStartTime.getTime();
      this.state.startTime = new Date(this.state.startTime.getTime() + pauseDuration);
    }

    this.state.pauseStartTime = null;
    this.state.isPaused = false;
    this.startInterval();
    this.emitSaveState();
  }

  // Stop timer and report the interrupted session as incomplete
  stop(): SessionData | null {
    if (!this.state.isRunning) {
      console.warn("Cannot stop: timer is not running");
      return null;
    }

    this.stopInterval();

    const elapsedSeconds = this.state.totalSeconds - this.state.remainingSeconds;
    const sessionData: SessionData = {
      date: formatIsoDate(new Date()),
      startTime: formatClockTime(this.state.startTime),
      endTime: formatClockTime(new Date()),
      duration: Math.max(1, Math.floor(elapsedSeconds / 60)),
      taskName: this.state.taskName,
      status: "incomplete",
      sessionType: this.state.sessionType,
    };

    this.state = this.createIdleState();
    this.completeCallbacks.forEach((callback) => callback(sessionData));

    return sessionData;
  }

  // Force stop interval (for unload)
  stopInterval(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  // Start interval for a restored timer (after loadPersistedState)
  resumeInterval(): void {
    if (this.state.isRunning && !this.state.isPaused) {
      this.startInterval();
    }
  }

  getState(): TimerState {
    return { ...this.state };
  }

  // Remaining time is computed from Date, not from the tick counter
  getRemainingTime(): number {
    if (!this.state.isRunning || this.state.isPaused || !this.state.startTime) {
      return this.state.remainingSeconds;
    }

    const elapsed = (Date.now() - this.state.startTime.getTime()) / 1000;
    const remaining = Math.max(0, this.state.totalSeconds - elapsed);

    return Math.floor(remaining);
  }

  updateSettings(settings: PomodoroSettings): void {
    this.settings = settings;
  }

  onTick(callback: (remainingSeconds: number, totalSeconds: number) => void): () => void {
    this.tickCallbacks.push(callback);
    return () => {
      this.tickCallbacks = this.tickCallbacks.filter((item) => item !== callback);
    };
  }

  onComplete(callback: (sessionData: SessionData) => void): () => void {
    this.completeCallbacks.push(callback);
    return () => {
      this.completeCallbacks = this.completeCallbacks.filter((item) => item !== callback);
    };
  }

  onSaveState(callback: (state: PersistedTimerState) => void): void {
    this.saveStateCallback = callback;
  }

  clearCallbacks(): void {
    this.tickCallbacks = [];
    this.completeCallbacks = [];
  }

  getSerializableState(): PersistedTimerState {
    return {
      ...this.state,
      startTime: this.state.startTime ? this.state.startTime.toISOString() : null,
      pauseStartTime: this.state.pauseStartTime ? this.state.pauseStartTime.toISOString() : null,
    };
  }

  loadPersistedState(serializedState: PersistedTimerState): void {
    this.state = {
      ...serializedState,
      startTime: serializedState.startTime ? new Date(serializedState.startTime) : null,
      pauseStartTime: serializedState.pauseStartTime
        ? new Date(serializedState.pauseStartTime)
        : null,
    };
  }

  private createIdleState(): TimerState {
    return {
      isRunning: false,
      isPaused: false,
      remainingSeconds: 0,
      totalSeconds: 0,
      taskName: "",
      startTime: null,
      pauseStartTime: null,
      sessionType: "work",
    };
  }

  private emitSaveState(): void {
    if (this.saveStateCallback) {
      this.saveStateCallback(this.getSerializableState());
    }
  }

  private startInterval(): void {
    this.stopInterval();
    let tickCount = 0;

    this.intervalId = window.setInterval(() => {
      if (this.state.isPaused) {
        return;
      }

      const remaining = this.getRemainingTime();
      this.state.remainingSeconds = remaining;

      this.tickCallbacks.forEach((callback) => callback(remaining, this.state.totalSeconds));

      tickCount++;
      if (tickCount >= 30) {
        tickCount = 0;
        this.emitSaveState();
      }

      if (remaining <= 0) {
        this.handleComplete();
      }
    }, 1000);
  }

  private handleComplete(): void {
    this.stopInterval();

    const sessionData: SessionData = {
      date: formatIsoDate(new Date()),
      startTime: formatClockTime(this.state.startTime),
      endTime: formatClockTime(new Date()),
      duration: Math.floor(this.state.totalSeconds / 60),
      taskName: this.state.taskName,
      status: "completed",
      sessionType: this.state.sessionType,
    };

    this.state.isRunning = false;
    this.state.isPaused = false;
    this.state.remainingSeconds = 0;

    this.completeCallbacks.forEach((callback) => callback(sessionData));
  }
}
