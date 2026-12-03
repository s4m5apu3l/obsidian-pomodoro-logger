import { BreathingEngine } from "../BreathingEngine";
import { BreathingPanel } from "../BreathingPanel";
import { BreathingSettings } from "../types";
import { shimObsidianDom } from "../__test_helpers__/dom";

const settings: BreathingSettings = {
	breathsPerRound: 3,
	progressiveBreaths: false,
	inhaleSeconds: 1,
	exhaleSeconds: 1,
	retentionSeconds: null,
	recoverySeconds: 2,
	rounds: 2,
	soundCues: false,
};

function createPanel() {
	const parent = document.createElement("div");
	const engine = new BreathingEngine(settings);
	const panel = new BreathingPanel(parent, engine);
	const root = parent.children[0] as HTMLElement;
	const buttons = root.querySelectorAll(".pmd-btn");

	return {
		engine,
		panel,
		root,
		start: buttons[0] as HTMLButtonElement,
		pause: buttons[1] as HTMLButtonElement,
		done: buttons[2] as HTMLButtonElement,
		stop: buttons[3] as HTMLButtonElement,
	};
}

function advance(seconds: number): void {
	jest.advanceTimersByTime(seconds * 1000);
}

describe("BreathingPanel", () => {
	beforeAll(() => {
		shimObsidianDom();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	test("shows the idle layout with the configured rounds", () => {
		const { root, start, pause, done, stop } = createPanel();

		expect(root.querySelector(".pmd-breath__phase")?.textContent).toBe("ready");
		expect(root.querySelector(".pmd-breath__counter")?.textContent).toBe("3");
		expect(root.querySelector(".pmd-breath__meta")?.textContent).toContain("2 rounds");
		expect(start.style.display).toBe("flex");
		expect(pause.style.display).toBe("none");
		expect(done.style.display).toBe("none");
		expect(stop.style.display).toBe("none");
	});

	test("starts a session from the panel", () => {
		jest.useFakeTimers();
		const { engine, root, start, pause, stop } = createPanel();

		start.click();

		expect(engine.getState().isRunning).toBe(true);
		expect(root.querySelector(".pmd-breath__phase")?.textContent).toBe("inhale");
		expect(start.style.display).toBe("none");
		expect(pause.style.display).toBe("flex");
		expect(stop.style.display).toBe("flex");
		engine.stop();
	});

	test("follows the phase sequence up to the hold", () => {
		jest.useFakeTimers();
		const { engine, root, done } = createPanel();
		engine.start();

		advance(1);
		expect(root.querySelector(".pmd-breath__phase")?.textContent).toBe("exhale");

		advance(5);
		expect(root.querySelector(".pmd-breath__phase")?.textContent).toBe("hold");
		expect(done.style.display).toBe("flex");
		expect(root.querySelector(".pmd-breath__counter")?.textContent).toBe("0");

		engine.stop();
	});

	test("done moves into the recovery breath", () => {
		jest.useFakeTimers();
		const { engine, root, done } = createPanel();
		engine.start();
		advance(6);

		done.click();

		expect(engine.getState().phase).toBe("recovery");
		expect(root.querySelector(".pmd-breath__phase")?.textContent).toBe("recovery breath");
		expect(root.querySelector(".pmd-breath__meta")?.textContent).toBe("round 1 / 2");

		engine.stop();
	});

	test("pause toggles the button label", () => {
		jest.useFakeTimers();
		const { engine, pause } = createPanel();
		engine.start();

		pause.click();
		expect(engine.getState().isPaused).toBe(true);
		expect(pause.textContent).toBe("resume");

		pause.click();
		expect(engine.getState().isPaused).toBe(false);
		expect(pause.textContent).toBe("pause");

		engine.stop();
	});

	test("stop returns the panel to idle", () => {
		jest.useFakeTimers();
		const { engine, root, stop, start } = createPanel();
		engine.start();

		stop.click();

		expect(engine.getState().isRunning).toBe(false);
		expect(root.querySelector(".pmd-breath__phase")?.textContent).toBe("ready");
		expect(start.style.display).toBe("flex");
	});

	test("shows completion after the last round", () => {
		jest.useFakeTimers();
		const { engine, root } = createPanel();
		engine.start();

		// round 1
		advance(6);
		engine.finishHold();
		advance(2);
		// round 2
		advance(6);
		engine.finishHold();
		advance(2);

		expect(engine.getState().phase).toBe("idle");
		expect(root.querySelector(".pmd-breath__phase")?.textContent).toBe("ready");
	});

	test("shows the last retention during the recovery breath", () => {
		jest.useFakeTimers();
		const { engine, root } = createPanel();
		engine.start();
		advance(6);
		advance(5);

		engine.finishHold();

		expect(root.querySelector(".pmd-breath__meta")?.textContent).toContain("hold 5s");
		engine.stop();
	});

	test("unsubscribes when destroyed", () => {
		jest.useFakeTimers();
		const { engine, panel, root } = createPanel();
		panel.destroy();
		const before = root.querySelector(".pmd-breath__phase")?.textContent;

		engine.start();

		expect(root.querySelector(".pmd-breath__phase")?.textContent).toBe(before);
		engine.stop();
	});
});
