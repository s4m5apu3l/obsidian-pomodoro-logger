import { BreathingSettings, SessionStatus } from "./types";

export type BreathingPhase = "idle" | "inhale" | "exhale" | "hold" | "recovery" | "complete";

export interface BreathingState {
  phase: BreathingPhase;
  isRunning: boolean;
  isPaused: boolean;
  round: number;
  breath: number;
  breathsPerRound: number;
  rounds: number;
  phaseProgress: number;
  phaseRemainingSeconds: number;
  holdSeconds: number;
  lastRetentionSeconds: number;
}

export interface BreathingResult {
  status: SessionStatus;
  startedAt: Date;
  finishedAt: Date;
  roundsCompleted: number;
  breathsCompleted: number;
  durationSeconds: number;
  retentionsSeconds: number[];
}

export type BreathingUpdateListener = (state: BreathingState) => void;
export type BreathingPhaseListener = (phase: BreathingPhase, state: BreathingState) => void;
export type BreathingFinishListener = (result: BreathingResult) => void;

const TICK_INTERVAL_MS = 250;
const IDLE_REMAINING_SECONDS = 0;

export class BreathingEngine {
  private settings: BreathingSettings;
  private phase: BreathingPhase = "idle";
  private phaseStartedAt = 0;
  private pausedAt: number | null = null;
  private isRunning = false;
  private isPaused = false;
  private round = 1;
  private breath = 0;
  private completedRounds = 0;
  private completedBreaths = 0;
  private startedAt: Date | null = null;
  private intervalId: number | null = null;
  private retentionsSeconds: number[] = [];
  private lastRetentionSeconds = 0;

  private updateListeners: BreathingUpdateListener[] = [];
  private phaseListeners: BreathingPhaseListener[] = [];
  private finishListeners: BreathingFinishListener[] = [];

  constructor(settings: BreathingSettings) {
    this.settings = settings;
  }

  updateSettings(settings: BreathingSettings): void {
    this.settings = settings;
  }

  start(): boolean {
    if (this.isRunning) {
      return false;
    }

    this.isRunning = true;
    this.isPaused = false;
    this.pausedAt = null;
    this.round = 1;
    this.breath = 1;
    this.completedRounds = 0;
    this.completedBreaths = 0;
    this.retentionsSeconds = [];
    this.lastRetentionSeconds = 0;
    this.startedAt = new Date();

    this.enterPhase("inhale");
    this.startTicking();
    return true;
  }

  pause(): void {
    if (!this.isRunning || this.isPaused) {
      return;
    }

    this.isPaused = true;
    this.pausedAt = Date.now();
    this.stopTicking();
    this.emitUpdate();
  }

  resume(): void {
    if (!this.isRunning || !this.isPaused) {
      return;
    }

    const pausedFor = this.pausedAt === null ? 0 : Date.now() - this.pausedAt;
    this.phaseStartedAt += pausedFor;
    this.pausedAt = null;
    this.isPaused = false;
    this.startTicking();
    this.emitUpdate();
  }

  finishHold(): void {
    if (this.phase !== "hold") {
      return;
    }

    this.recordRetention();
    this.enterPhase("recovery");
  }

  stop(): BreathingResult | null {
    if (!this.isRunning) {
      return null;
    }

    const result = this.buildResult("incomplete");
    this.reset();
    this.finishListeners.forEach((listener) => listener(result));
    return result;
  }

  getState(): BreathingState {
    return {
      phase: this.phase,
      isRunning: this.isRunning,
      isPaused: this.isPaused,
      round: this.round,
      breath: this.breath,
      breathsPerRound: this.targetBreaths(),
      rounds: this.settings.rounds,
      phaseProgress: this.phaseProgress(),
      phaseRemainingSeconds: this.phaseRemainingSeconds(),
      holdSeconds: this.holdSeconds(),
      lastRetentionSeconds: this.lastRetentionSeconds,
    };
  }

  onUpdate(listener: BreathingUpdateListener): () => void {
    this.updateListeners.push(listener);
    return () => {
      this.updateListeners = this.updateListeners.filter((item) => item !== listener);
    };
  }

  onPhaseChange(listener: BreathingPhaseListener): () => void {
    this.phaseListeners.push(listener);
    return () => {
      this.phaseListeners = this.phaseListeners.filter((item) => item !== listener);
    };
  }

  onFinish(listener: BreathingFinishListener): () => void {
    this.finishListeners.push(listener);
    return () => {
      this.finishListeners = this.finishListeners.filter((item) => item !== listener);
    };
  }

  private startTicking(): void {
    this.stopTicking();
    this.intervalId = window.setInterval(() => this.tick(), TICK_INTERVAL_MS);
  }

  private stopTicking(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private tick(): void {
    if (!this.isRunning || this.isPaused) {
      return;
    }

    const elapsedMs = Date.now() - this.phaseStartedAt;

    switch (this.phase) {
      case "inhale":
        if (elapsedMs >= this.settings.inhaleSeconds * 1000) {
          this.enterPhase("exhale");
        }
        break;
      case "exhale":
        if (elapsedMs >= this.settings.exhaleSeconds * 1000) {
          this.completedBreaths += 1;
          if (this.breath >= this.targetBreaths()) {
            this.enterPhase("hold");
          } else {
            this.breath += 1;
            this.enterPhase("inhale");
          }
        }
        break;
      case "hold":
        if (
          this.settings.retentionSeconds !== null &&
          elapsedMs >= this.settings.retentionSeconds * 1000
        ) {
          this.recordRetention();
          this.enterPhase("recovery");
        }
        break;
      case "recovery":
        if (elapsedMs >= this.settings.recoverySeconds * 1000) {
          this.completedRounds = this.round;
          if (this.round >= this.settings.rounds) {
            this.complete();
            return;
          }
          this.round += 1;
          this.breath = 1;
          this.enterPhase("inhale");
        }
        break;
      default:
        break;
    }

    if (this.isRunning && this.phase !== "complete") {
      this.emitUpdate();
    }
  }

  private complete(): void {
    const result = this.buildResult("completed");
    this.reset();
    this.finishListeners.forEach((listener) => listener(result));
  }

  private buildResult(status: SessionStatus): BreathingResult {
    const finishedAt = new Date();
    const startedAt = this.startedAt ?? finishedAt;

    return {
      status,
      startedAt,
      finishedAt,
      roundsCompleted: this.completedRounds,
      breathsCompleted: this.completedBreaths,
      durationSeconds: Math.max(1, Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000)),
      retentionsSeconds: [...this.retentionsSeconds],
    };
  }

  private reset(): void {
    this.stopTicking();
    this.phase = "idle";
    this.phaseStartedAt = 0;
    this.pausedAt = null;
    this.isRunning = false;
    this.isPaused = false;
    this.round = 1;
    this.breath = 0;
    this.completedRounds = 0;
    this.completedBreaths = 0;
    this.retentionsSeconds = [];
    this.lastRetentionSeconds = 0;
    this.startedAt = null;
    this.emitUpdate();
  }

  // Official method: 30 deep breaths, then add ten breaths per round in the advanced variant
  private targetBreaths(): number {
    if (!this.settings.progressiveBreaths) {
      return this.settings.breathsPerRound;
    }

    return Math.min(90, this.settings.breathsPerRound + (this.round - 1) * 10);
  }

  private recordRetention(): void {
    if (this.phaseElapsedMs() === 0) {
      return;
    }

    this.lastRetentionSeconds = Math.floor(this.phaseElapsedMs() / 1000);
    this.retentionsSeconds.push(this.lastRetentionSeconds);
  }

  private enterPhase(phase: BreathingPhase): void {
    this.phase = phase;
    this.phaseStartedAt = Date.now();
    this.emitPhase();
    this.emitUpdate();
  }

  private emitUpdate(): void {
    const state = this.getState();
    this.updateListeners.forEach((listener) => listener(state));
  }

  private emitPhase(): void {
    const state = this.getState();
    this.phaseListeners.forEach((listener) => listener(this.phase, state));
  }

  private phaseElapsedMs(): number {
    if (this.phase === "idle" || this.phase === "complete" || this.phaseStartedAt === 0) {
      return 0;
    }
    return Math.max(0, Date.now() - this.phaseStartedAt);
  }

  private phaseDurationMs(): number {
    switch (this.phase) {
      case "inhale":
        return this.settings.inhaleSeconds * 1000;
      case "exhale":
        return this.settings.exhaleSeconds * 1000;
      case "recovery":
        return this.settings.recoverySeconds * 1000;
      case "hold":
        return this.settings.retentionSeconds === null ? 0 : this.settings.retentionSeconds * 1000;
      default:
        return 0;
    }
  }

  private phaseProgress(): number {
    if (this.phase === "hold" && this.settings.retentionSeconds === null) {
      return 1;
    }

    const duration = this.phaseDurationMs();
    if (duration === 0) {
      return 0;
    }

    return Math.min(1, this.phaseElapsedMs() / duration);
  }

  private phaseRemainingSeconds(): number {
    const duration = this.phaseDurationMs();
    if (duration === 0) {
      return IDLE_REMAINING_SECONDS;
    }

    return Math.max(0, Math.ceil((duration - this.phaseElapsedMs()) / 1000));
  }

  private holdSeconds(): number {
    if (this.phase !== "hold") {
      return 0;
    }

    return Math.floor(this.phaseElapsedMs() / 1000);
  }
}
