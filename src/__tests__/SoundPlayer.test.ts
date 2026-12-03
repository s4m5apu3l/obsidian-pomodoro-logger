import { SoundPlayer } from "../SoundPlayer";

type MockContext = {
	createOscillator: jest.Mock;
	createGain: jest.Mock;
	destination: object;
	currentTime: number;
	state: string;
	resume: jest.Mock;
	close: jest.Mock;
};

function createMockContext(): MockContext {
	const oscillator = {
		connect: jest.fn(),
		start: jest.fn(),
		stop: jest.fn(),
		frequency: { value: 0 },
		type: "sine",
	};

	const gain = {
		connect: jest.fn(),
		gain: {
			setValueAtTime: jest.fn(),
			exponentialRampToValueAtTime: jest.fn(),
		},
	};

	return {
		createOscillator: jest.fn(() => oscillator),
		createGain: jest.fn(() => gain),
		destination: {},
		currentTime: 0,
		state: "running",
		resume: jest.fn(),
		close: jest.fn(),
	};
}

describe("SoundPlayer", () => {
	let context: MockContext;

	beforeEach(() => {
		context = createMockContext();
		(window as any).AudioContext = jest.fn(() => context);
	});

	test("creates the audio context only once", () => {
		const player = new SoundPlayer();

		player.playTone(440, 0.1);
		player.playTone(520, 0.1);

		expect((window as any).AudioContext).toHaveBeenCalledTimes(1);
		expect(context.createOscillator).toHaveBeenCalledTimes(2);
	});

	test("starts and stops every tone", () => {
		const player = new SoundPlayer();
		player.playTone(440, 0.25);

		const oscillator = context.createOscillator.mock.results[0].value;
		expect(oscillator.start).toHaveBeenCalled();
		expect(oscillator.stop).toHaveBeenCalled();
		expect(oscillator.frequency.value).toBe(440);
	});

	test("completion plays two tones", () => {
		const player = new SoundPlayer();
		player.playCompletion();

		expect(context.createOscillator).toHaveBeenCalledTimes(2);
	});

	test("resumes a suspended context", () => {
		context.state = "suspended";
		const player = new SoundPlayer();

		player.playTone(440, 0.1);

		expect(context.resume).toHaveBeenCalled();
	});

	test("closes the context on dispose", () => {
		const player = new SoundPlayer();
		player.playTone(440, 0.1);
		player.dispose();

		expect(context.close).toHaveBeenCalled();
	});

	test("dispose without a context is a no-op", () => {
		const player = new SoundPlayer();
		expect(() => player.dispose()).not.toThrow();
	});

	test("stays silent when the platform has no audio context", () => {
		(window as any).AudioContext = undefined;
		(window as any).webkitAudioContext = undefined;
		const player = new SoundPlayer();

		expect(() => player.playTone(440, 0.1)).not.toThrow();
	});
});
