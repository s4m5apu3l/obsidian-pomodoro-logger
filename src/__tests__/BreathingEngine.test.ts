import { BreathingEngine, BreathingPhase } from "../BreathingEngine";
import { BreathingSettings } from "../types";

const fastSettings: BreathingSettings = {
	breathsPerRound: 3,
	progressiveBreaths: false,
	inhaleSeconds: 1,
	exhaleSeconds: 1,
	retentionSeconds: null,
	recoverySeconds: 2,
	rounds: 2,
	soundCues: false,
};

function advance(seconds: number): void {
	jest.advanceTimersByTime(seconds * 1000);
}

describe("BreathingEngine", () => {
	let engine: BreathingEngine;

	beforeEach(() => {
		jest.useFakeTimers();
		engine = new BreathingEngine(fastSettings);
	});

	afterEach(() => {
		engine.stop();
		jest.useRealTimers();
	});

	test("starts in idle and begins with the first inhale", () => {
		expect(engine.getState().phase).toBe<BreathingPhase>("idle");

		expect(engine.start()).toBe(true);

		const state = engine.getState();
		expect(state.phase).toBe<BreathingPhase>("inhale");
		expect(state.isRunning).toBe(true);
		expect(state.round).toBe(1);
		expect(state.breath).toBe(1);
		expect(state.breathsPerRound).toBe(3);
	});

	test("refuses a second start while running", () => {
		engine.start();
		expect(engine.start()).toBe(false);
	});

	test("moves from inhale to exhale and counts breaths", () => {
		engine.start();
		advance(1);
		expect(engine.getState().phase).toBe<BreathingPhase>("exhale");

		advance(1);
		const state = engine.getState();
		expect(state.phase).toBe<BreathingPhase>("inhale");
		expect(state.breath).toBe(2);
	});

	test("enters the hold after the last breath of a round", () => {
		engine.start();
		advance(6);

		const state = engine.getState();
		expect(state.phase).toBe<BreathingPhase>("hold");
		expect(state.round).toBe(1);
	});

	test("hold counts up and stays open without a retention limit", () => {
		engine.start();
		advance(6);
		advance(5);

		const state = engine.getState();
		expect(state.phase).toBe<BreathingPhase>("hold");
		expect(state.holdSeconds).toBe(5);
	});

	test("done moves the hold into the recovery breath", () => {
		engine.start();
		advance(6);
		engine.finishHold();

		expect(engine.getState().phase).toBe<BreathingPhase>("recovery");
	});

	test("recovers into the next round and completes after the last round", () => {
		const finished = jest.fn();
		engine.onFinish(finished);

		engine.start();
		advance(6);
		engine.finishHold();
		advance(2);

		const secondRound = engine.getState();
		expect(secondRound.phase).toBe<BreathingPhase>("inhale");
		expect(secondRound.round).toBe(2);
		expect(secondRound.breath).toBe(1);

		advance(6);
		engine.finishHold();
		advance(2);

		expect(finished).toHaveBeenCalledTimes(1);
		const result = finished.mock.calls[0][0];
		expect(result.status).toBe("completed");
		expect(result.roundsCompleted).toBe(2);
		expect(result.breathsCompleted).toBe(6);
		expect(engine.getState().phase).toBe<BreathingPhase>("idle");
	});

	test("closes the hold automatically when a retention limit is set", () => {
		engine = new BreathingEngine({ ...fastSettings, retentionSeconds: 2 });
		engine.start();
		advance(6);
		expect(engine.getState().phase).toBe<BreathingPhase>("hold");

		advance(2);
		expect(engine.getState().phase).toBe<BreathingPhase>("recovery");
	});

	test("pause freezes the phase and resume continues it", () => {
		engine.start();
		advance(1);
		engine.pause();

		expect(engine.getState().isPaused).toBe(true);
		advance(10);
		expect(engine.getState().phase).toBe<BreathingPhase>("exhale");

		engine.resume();
		advance(1);
		expect(engine.getState().phase).toBe<BreathingPhase>("inhale");
		expect(engine.getState().breath).toBe(2);
	});

	test("stop reports an incomplete session and resets", () => {
		const finished = jest.fn();
		engine.onFinish(finished);
		engine.start();
		advance(3);
		engine.stop();

		expect(finished).toHaveBeenCalledTimes(1);
		expect(finished.mock.calls[0][0].status).toBe("incomplete");
		expect(engine.getState().phase).toBe<BreathingPhase>("idle");
		expect(engine.getState().isRunning).toBe(false);
	});

	test("stop on an idle engine returns null", () => {
		expect(engine.stop()).toBeNull();
	});

	test("update listeners can unsubscribe", () => {
		const listener = jest.fn();
		const unsubscribe = engine.onUpdate(listener);
		unsubscribe();

		engine.start();
		expect(listener).not.toHaveBeenCalled();
	});

	test("phase listeners receive every transition", () => {
		const phases: BreathingPhase[] = [];
		engine.onPhaseChange((phase) => phases.push(phase));

		engine.start();
		advance(1);

		expect(phases).toEqual(["inhale", "exhale"]);
	});

	test("settings updates apply to the next breath", () => {
		engine.start();
		engine.updateSettings({ ...fastSettings, breathsPerRound: 5 });

		expect(engine.getState().breathsPerRound).toBe(5);
	});

	test("progressive mode adds ten breaths every round", () => {
		engine = new BreathingEngine({ ...fastSettings, progressiveBreaths: true });
		engine.start();
		expect(engine.getState().breathsPerRound).toBe(3);

		advance(6);
		engine.finishHold();
		advance(2);

		expect(engine.getState().round).toBe(2);
		expect(engine.getState().breathsPerRound).toBe(13);
	});

	test("records the retention of every round", () => {
		const finished = jest.fn();
		engine.onFinish(finished);
		engine.start();

		advance(6);
		advance(4);
		engine.finishHold();
		expect(engine.getState().lastRetentionSeconds).toBe(4);

		advance(2);
		engine.stop();

		const result = finished.mock.calls[0][0];
		expect(result.retentionsSeconds).toEqual([4]);
	});
});
