import { PluginData, PluginStore } from "../PluginStore";
import { DEFAULT_SETTINGS } from "../types";

function createStore(initial: PluginData = {}) {
	let saved: PluginData | null = initial;
	const io = {
		load: jest.fn(async () => saved),
		save: jest.fn(async (data: PluginData) => {
			saved = { ...data };
		}),
	};
	const store = new PluginStore(io);

	return {
		store,
		io,
		read: () => saved,
	};
}

describe("PluginStore", () => {
	test("loads the saved snapshot", async () => {
		const { store } = createStore({ settings: { workDuration: 30 } });

		const data = await store.load();

		expect(data.settings).toEqual({ workDuration: 30 });
	});

	test("turns a missing file into an empty snapshot", async () => {
		const store = new PluginStore({ load: async () => null, save: async () => undefined });

		await expect(store.load()).resolves.toEqual({});
	});

	test("keeps timer state when settings are written", async () => {
		const timerState = {
			state: {
				isRunning: true,
				isPaused: false,
				remainingSeconds: 600,
				totalSeconds: 1500,
				taskName: "Deep work",
				startTime: null,
				pauseStartTime: null,
				sessionType: "work" as const,
			},
			timestamp: 42,
		};
		const { store, read } = createStore({ settings: {}, timerState });
		await store.load();

		await store.update({ settings: { ...DEFAULT_SETTINGS, workDuration: 45 } });

		const saved = read();
		expect(saved?.settings).toMatchObject({ workDuration: 45 });
		expect(saved?.timerState).toEqual(timerState);
	});

	test("keeps settings when timer state is written", async () => {
		const { store, read } = createStore({ settings: { ...DEFAULT_SETTINGS } });
		await store.load();

		await store.update({
			timerState: {
				state: {
					isRunning: true,
					isPaused: false,
					remainingSeconds: 60,
					totalSeconds: 120,
					taskName: "Task",
					startTime: null,
					pauseStartTime: null,
					sessionType: "work",
				},
				timestamp: 1,
			},
		});

		expect(read()?.settings).toMatchObject({ workDuration: 25 });
	});

	test("removes timer state and pending session independently", async () => {
		const { store, read } = createStore({
			settings: { ...DEFAULT_SETTINGS },
			timerState: {
				state: {
					isRunning: false,
					isPaused: false,
					remainingSeconds: 0,
					totalSeconds: 0,
					taskName: "",
					startTime: null,
					pauseStartTime: null,
					sessionType: "work",
				},
				timestamp: 1,
			},
			pendingSession: {
				date: "2024-01-15",
				startTime: "09:00:00",
				endTime: "09:25:00",
				duration: 25,
				taskName: "Task",
				status: "completed",
			},
		});
		await store.load();

		await store.removeTimerState();
		expect(read()?.timerState).toBeUndefined();
		expect(read()?.pendingSession).toBeDefined();

		await store.removePendingSession();
		expect(read()?.pendingSession).toBeUndefined();
	});

	test("serializes concurrent writes in order", async () => {
		const writes: number[] = [];
		const store = new PluginStore({
			load: async () => ({}),
			save: async (data: PluginData) => {
				await new Promise((resolve) => setTimeout(resolve, 5));
				writes.push((data.settings as { workDuration: number }).workDuration);
			},
		});
		await store.load();

		await Promise.all([
			store.update({ settings: { ...DEFAULT_SETTINGS, workDuration: 10 } }),
			store.update({ settings: { ...DEFAULT_SETTINGS, workDuration: 20 } }),
			store.update({ settings: { ...DEFAULT_SETTINGS, workDuration: 30 } }),
		]);

		expect(writes).toEqual([10, 20, 30]);
	});

	test("surfaces write failures and keeps working afterwards", async () => {
		let attempts = 0;
		const store = new PluginStore({
			load: async () => ({}),
			save: async () => {
				attempts += 1;
				if (attempts === 1) {
					throw new Error("disk full");
				}
			},
		});
		await store.load();

		await expect(store.update({ settings: { ...DEFAULT_SETTINGS } })).rejects.toThrow(
			"disk full",
		);
		await expect(store.update({ settings: { ...DEFAULT_SETTINGS } })).resolves.toBeUndefined();
		expect(attempts).toBe(2);
	});
});
