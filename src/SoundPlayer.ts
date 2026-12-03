type AudioContextConstructor = new () => AudioContext;

export class SoundPlayer {
  private context: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (this.context) {
      return this.context;
    }

    const globalWindow = window as typeof window & {
      webkitAudioContext?: AudioContextConstructor;
    };
    const ContextConstructor =
      (window.AudioContext as AudioContextConstructor | undefined) ??
      globalWindow.webkitAudioContext;

    if (!ContextConstructor) {
      return null;
    }

    this.context = new ContextConstructor();
    return this.context;
  }

  playTone(frequency: number, durationSeconds: number, volume = 0.2, delaySeconds = 0): void {
    try {
      const context = this.getContext();
      if (!context) {
        return;
      }

      if (context.state === "suspended" && typeof context.resume === "function") {
        void context.resume();
      }

      const startAt = context.currentTime + delaySeconds;
      const endAt = startAt + durationSeconds;
      const oscillator = context.createOscillator();
      const gainNode = context.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(context.destination);

      oscillator.frequency.value = frequency;
      oscillator.type = "sine";

      gainNode.gain.setValueAtTime(volume, startAt);
      gainNode.gain.exponentialRampToValueAtTime(0.01, endAt);

      oscillator.start(startAt);
      oscillator.stop(endAt);
    } catch (error) {
      console.warn("SoundPlayer: Failed to play tone", error);
    }
  }

  playCompletion(): void {
    this.playTone(880, 0.25, 0.25);
    this.playTone(660, 0.3, 0.2, 0.22);
  }

  playBreathCue(frequency: number): void {
    this.playTone(frequency, 0.12, 0.12);
  }

  dispose(): void {
    if (!this.context) {
      return;
    }

    const context = this.context;
    this.context = null;

    try {
      void context.close();
    } catch (error) {
      console.warn("SoundPlayer: Failed to close audio context", error);
    }
  }
}
