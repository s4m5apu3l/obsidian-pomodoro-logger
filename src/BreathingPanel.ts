import { BreathingEngine, BreathingPhase, BreathingState } from "./BreathingEngine";

const PHASE_LABELS: Record<BreathingPhase, string> = {
  idle: "ready",
  inhale: "inhale",
  exhale: "exhale",
  hold: "hold",
  recovery: "recovery breath",
  complete: "complete",
};

const PHASE_HINTS: Record<BreathingPhase, string> = {
  idle: "sit or lie down. deep breaths, then hold.",
  inhale: "deep into the belly",
  exhale: "let go through the mouth, no force",
  hold: "hold until you feel the urge to breathe, then tap done",
  recovery: "one giant breath, hold it",
  complete: "session finished",
};

export class BreathingPanel {
  private readonly root: HTMLElement;
  private readonly engine: BreathingEngine;
  private readonly unsubscribe: () => void;

  private phaseEl: HTMLElement | null = null;
  private counterEl: HTMLElement | null = null;
  private metaEl: HTMLElement | null = null;
  private hintEl: HTMLElement | null = null;
  private ringFill: SVGCircleElement | null = null;
  private startButton: HTMLButtonElement | null = null;
  private pauseButton: HTMLButtonElement | null = null;
  private doneButton: HTMLButtonElement | null = null;
  private stopButton: HTMLButtonElement | null = null;

  private static readonly RADIUS = 90;
  private static readonly CIRCUMFERENCE = 2 * Math.PI * BreathingPanel.RADIUS;

  constructor(parent: HTMLElement, engine: BreathingEngine) {
    this.engine = engine;
    this.root = parent.createDiv({ cls: "pmd-breath" });
    this.render();
    this.unsubscribe = engine.onUpdate((state) => this.update(state));
    this.update(engine.getState());
  }

  destroy(): void {
    this.unsubscribe();
  }

  private render(): void {
    const badge = this.root.createDiv({ cls: "pmd-badge pmd-badge--breath" });
    badge.setText("breath");

    const ringWrap = this.root.createDiv({ cls: "pmd-breath__ring-wrap" });
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "pmd-ring pmd-breath__ring");
    svg.setAttribute("width", "200");
    svg.setAttribute("height", "200");
    svg.setAttribute("viewBox", "0 0 200 200");
    ringWrap.appendChild(svg);

    const bgCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    bgCircle.setAttribute("class", "pmd-ring__bg");
    bgCircle.setAttribute("cx", "100");
    bgCircle.setAttribute("cy", "100");
    bgCircle.setAttribute("r", String(BreathingPanel.RADIUS));
    svg.appendChild(bgCircle);

    this.ringFill = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    this.ringFill.setAttribute("class", "pmd-ring__fill pmd-breath__fill");
    this.ringFill.setAttribute("cx", "100");
    this.ringFill.setAttribute("cy", "100");
    this.ringFill.setAttribute("r", String(BreathingPanel.RADIUS));
    this.ringFill.setAttribute("stroke-dasharray", String(BreathingPanel.CIRCUMFERENCE));
    this.ringFill.setAttribute("stroke-dashoffset", "0");
    svg.appendChild(this.ringFill);

    const overlay = ringWrap.createDiv({ cls: "pmd-ring__overlay pmd-breath__overlay" });
    this.phaseEl = overlay.createDiv({ cls: "pmd-breath__phase" });
    this.counterEl = overlay.createDiv({ cls: "pmd-breath__counter" });
    this.metaEl = overlay.createDiv({ cls: "pmd-breath__meta" });

    this.hintEl = this.root.createDiv({ cls: "pmd-breath__hint" });

    const controls = this.root.createDiv({ cls: "pmd-controls pmd-controls--breath" });
    this.startButton = this.createButton(controls, "start", "pmd-btn--primary", () => {
      this.engine.start();
    });
    this.pauseButton = this.createButton(controls, "pause", "pmd-btn--secondary", () => {
      const state = this.engine.getState();
      if (state.isPaused) {
        this.engine.resume();
      } else {
        this.engine.pause();
      }
    });
    this.doneButton = this.createButton(controls, "done", "pmd-btn--primary", () => {
      this.engine.finishHold();
    });
    this.stopButton = this.createButton(controls, "stop", "pmd-btn--ghost", () => {
      this.engine.stop();
    });

    this.root.createDiv({
      cls: "pmd-breath__safety",
      text: "never in or near water, never while driving",
    });
  }

  private createButton(
    parent: HTMLElement,
    label: string,
    modifier: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = parent.createEl("button", {
      text: label,
      cls: `pmd-btn ${modifier}`,
    }) as HTMLButtonElement;
    button.addEventListener("click", onClick);
    return button;
  }

  private update(state: BreathingState): void {
    if (!this.phaseEl || !this.counterEl || !this.metaEl || !this.hintEl) {
      return;
    }

    this.root.dataset.phase = state.phase;
    this.root.classList.toggle("pmd-breath--running", state.isRunning && !state.isPaused);

    this.phaseEl.setText(PHASE_LABELS[state.phase]);
    this.hintEl.setText(PHASE_HINTS[state.phase]);

    if (state.phase === "hold") {
      this.counterEl.setText(String(state.holdSeconds));
    } else if (state.phase === "idle" || state.phase === "complete") {
      this.counterEl.setText(String(state.breathsPerRound));
    } else {
      this.counterEl.setText(String(state.phaseRemainingSeconds));
    }

    this.metaEl.setText(this.metaText(state));
    this.updateRing(state);
    this.updateButtons(state);
  }

  private metaText(state: BreathingState): string {
    if (state.phase === "idle" || state.phase === "complete") {
      return `${state.rounds} rounds · ${state.breathsPerRound} breaths`;
    }

    if (state.phase === "hold") {
      return `round ${state.round} / ${state.rounds}`;
    }

    if (state.phase === "recovery") {
      if (state.lastRetentionSeconds > 0) {
        return `hold ${state.lastRetentionSeconds}s · round ${state.round} / ${state.rounds}`;
      }
      return `round ${state.round} / ${state.rounds}`;
    }

    return `breath ${state.breath} / ${state.breathsPerRound}`;
  }

  private updateRing(state: BreathingState): void {
    if (!this.ringFill) {
      return;
    }

    const offset = BreathingPanel.CIRCUMFERENCE * (1 - state.phaseProgress);
    this.ringFill.style.strokeDashoffset = String(offset);
  }

  private updateButtons(state: BreathingState): void {
    const running = state.isRunning;

    if (this.startButton) {
      this.startButton.style.display = running ? "none" : "flex";
    }
    if (this.pauseButton) {
      this.pauseButton.style.display = running ? "flex" : "none";
      this.pauseButton.setText(state.isPaused ? "resume" : "pause");
    }
    if (this.doneButton) {
      this.doneButton.style.display = state.phase === "hold" ? "flex" : "none";
    }
    if (this.stopButton) {
      this.stopButton.style.display = running ? "flex" : "none";
    }
  }
}
