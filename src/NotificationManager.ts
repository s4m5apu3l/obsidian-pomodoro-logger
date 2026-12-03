import { Notice } from "obsidian";
import { NotificationSettings, TimerSessionType } from "./types";
import { SoundPlayer } from "./SoundPlayer";
import { formatSecondsClock } from "./timeFormat";

export class NotificationManager {
  private settings: NotificationSettings;
  private soundPlayer: SoundPlayer;

  constructor(settings: NotificationSettings, soundPlayer: SoundPlayer = new SoundPlayer()) {
    this.settings = settings;
    this.soundPlayer = soundPlayer;
  }

  /**
   * Notify when timer starts
   * @param taskName Name of the task
   * @param duration Duration in minutes
   */
  notifyTimerStarted(taskName: string, duration: number): void {
    this.showNotice(`⏱️ Timer started: "${taskName}" (${duration} min)`);
  }

  /**
   * Notify when timer is paused
   * @param remainingTime Remaining time in seconds
   */
  notifyTimerPaused(remainingTime: number): void {
    this.showNotice(`⏸️ Timer paused (${formatSecondsClock(remainingTime)} remaining)`);
  }

  /**
   * Notify when timer completes
   * @param sessionType Type of session (work or break)
   */
  notifyTimerCompleted(sessionType: TimerSessionType): void {
    const message =
      sessionType === "work"
        ? "✅ Work session completed! Time for a break."
        : "✅ Break completed! Ready to work.";

    this.showNotice(message);

    if (this.settings.soundEnabled) {
      this.soundPlayer.playCompletion();
    }
  }

  notifyTimerStopped(sessionType: TimerSessionType): void {
    const message =
      sessionType === "work" ? "⏹️ Work session stopped." : "⏹️ Break session stopped.";

    this.showNotice(message);
  }

  /**
   * Notify about an incomplete session found after a restart
   * @param taskName Name of the task
   * @param remainingTime Remaining time in seconds
   */
  notifyIncompleteSession(taskName: string, remainingTime: number): void {
    this.showNotice(
      `⚠️ Incomplete session: "${taskName}" (${formatSecondsClock(remainingTime)} remaining)`,
      10000,
    );
  }

  /**
   * Notify when a breathing session finishes
   * @param rounds Completed rounds
   * @param minutes Duration in minutes
   */
  notifyBreathingCompleted(rounds: number, minutes: number): void {
    this.showNotice(`🌬️ Breathing done: ${rounds} rounds in ${minutes} min.`);

    if (this.settings.soundEnabled) {
      this.soundPlayer.playCompletion();
    }
  }

  /**
   * Enable or disable sound notifications
   * @param enabled Whether sound is enabled
   */
  setSoundEnabled(enabled: boolean): void {
    this.settings.soundEnabled = enabled;
  }

  /**
   * Update notification settings
   * @param settings New notification settings
   */
  updateSettings(settings: NotificationSettings): void {
    this.settings = settings;
  }

  /**
   * Play a breathing cue, used by the breathing engine phase changes
   */
  playBreathingCue(frequency: number): void {
    if (!this.settings.soundEnabled) {
      return;
    }
    this.soundPlayer.playBreathCue(frequency);
  }

  dispose(): void {
    this.soundPlayer.dispose();
  }

  private showNotice(message: string, duration: number = 5000): void {
    new Notice(message, duration);
  }
}
