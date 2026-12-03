import { SidebarView } from "../SidebarView";
import { WorkspaceLeaf } from "obsidian";
import { BreathingEngine } from "../BreathingEngine";
import { DEFAULT_BREATHING, DEFAULT_SETTINGS, PomodoroSettings } from "../types";
import { TimerManager } from "../TimerManager";
import { shimObsidianDom } from "../__test_helpers__/dom";

function createPluginStub(viewRef: { current: SidebarView | null }) {
	const settings: PomodoroSettings = {
		...DEFAULT_SETTINGS,
		breathing: { ...DEFAULT_BREATHING },
	};
	const timerManager = new TimerManager(settings);
	const breathingEngine = new BreathingEngine(settings.breathing);
	const notificationManager = {
		notifyTimerStarted: jest.fn(),
		notifyTimerPaused: jest.fn(),
		notifyBreathingCompleted: jest.fn(),
		playBreathingCue: jest.fn(),
	};

	return {
		settings,
		timerManager,
		breathingEngine,
		notificationManager,
		saveSettings: jest.fn(async () => undefined),
		recoverSessionOnce: jest.fn(async () => undefined),
		setTheme: jest.fn(async (theme: PomodoroSettings["theme"]) => {
			settings.theme = theme;
			viewRef.current?.applyTheme();
		}),
		refreshStatistics: jest.fn(async () => {
			viewRef.current?.updateStatistics(
				{
					today: { completedSessions: 1, totalMinutes: 25 },
					thisWeek: { completedSessions: 4, totalMinutes: 100 },
					thisMonth: { completedSessions: 9, totalMinutes: 225 },
				},
				{
					today: { completedSessions: 0, totalMinutes: 0 },
					thisWeek: { completedSessions: 2, totalMinutes: 14 },
					thisMonth: { completedSessions: 6, totalMinutes: 42 },
				},
			);
		}),
	};
}

async function openView() {
	const viewRef: { current: SidebarView | null } = { current: null };
	const plugin = createPluginStub(viewRef);
	const view = new SidebarView(new WorkspaceLeaf(), plugin as any);
	viewRef.current = view;

	const containerEl = view.containerEl as HTMLElement;
	containerEl.appendChild(document.createElement("div"));
	const content = document.createElement("div");
	containerEl.appendChild(content);

	await view.onOpen();
	return { view, plugin, container: content };
}

describe("SidebarView", () => {
	beforeAll(() => {
		shimObsidianDom();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	test("renders the header, timer, statistics and breathing panel", async () => {
		const { container } = await openView();

		expect(container.classList.contains("pomodoro-sidebar")).toBe(true);
		expect(container.querySelector(".pmd-time")?.textContent).toBe("25:00");
		expect(container.querySelectorAll(".pmd-stat")).toHaveLength(3);
		expect(container.querySelector(".pmd-stat__value")?.textContent).toBe("1");
		expect(container.querySelector(".pmd-breath-stat")?.textContent).toContain("2 week");
		expect(container.querySelector(".pmd-breath")).not.toBeNull();
	});

	test("applies the saved theme", async () => {
		const { plugin, view } = await openView();

		plugin.settings.theme = "terminal";
		view.applyTheme();

		expect(view.containerEl.querySelector(".pomodoro-sidebar")?.getAttribute("data-pmd-theme")).toBe(
			"terminal",
		);
	});

	test("theme button opens the picker and a chip applies a theme", async () => {
		const { plugin, container } = await openView();
		const themeButton = container.querySelector(".pmd-theme") as HTMLButtonElement;
		const themeBar = container.querySelector(".pmd-themes") as HTMLElement;

		themeButton.click();
		expect(themeBar.classList.contains("pmd-themes--hidden")).toBe(false);

		const lightChip = container.querySelector(
			'[data-pmd-theme-preview="light"]',
		) as HTMLButtonElement;
		lightChip.click();
		await Promise.resolve();
		await Promise.resolve();

		expect(plugin.settings.theme).toBe("light");
		expect(container.getAttribute("data-pmd-theme")).toBe("light");
		expect(themeBar.classList.contains("pmd-themes--hidden")).toBe(true);
		expect(lightChip.classList.contains("pmd-theme-card--active")).toBe(true);
	});

	test("renders six theme chips", async () => {
		const { container } = await openView();

		expect(container.querySelectorAll(".pmd-theme-card")).toHaveLength(6);
	});

	test("mode switch hides the focus body and shows breathing", async () => {
		const { container, plugin } = await openView();
		const buttons = container.querySelectorAll(".pmd-mode-btn");
		const focusBody = container.querySelector(".pmd-mode--focus") as HTMLElement;
		const breathingBody = container.querySelector(".pmd-mode--breathing") as HTMLElement;

		(buttons[1] as HTMLButtonElement).click();

		expect(focusBody.classList.contains("pmd-mode--hidden")).toBe(true);
		expect(breathingBody.classList.contains("pmd-mode--hidden")).toBe(false);
		expect(plugin.breathingEngine.getState().phase).toBe("idle");
	});

	test("start button starts the timer for the typed task", async () => {
		const { container, plugin } = await openView();
		const input = container.querySelector(".pmd-input") as HTMLInputElement;
		const start = container.querySelector(".pmd-btn--primary") as HTMLButtonElement;

		input.value = "Deep work";
		start.click();

		expect(plugin.timerManager.getState().isRunning).toBe(true);
		expect(plugin.timerManager.getState().taskName).toBe("Deep work");
		expect(plugin.notificationManager.notifyTimerStarted).toHaveBeenCalled();

		plugin.timerManager.stop();
	});

	test("blocks start without a task name", async () => {
		const { container, plugin } = await openView();
		const start = container.querySelector(".pmd-btn--primary") as HTMLButtonElement;

		start.click();

		expect(plugin.timerManager.getState().isRunning).toBe(false);
		expect(container.querySelector(".pmd-input--invalid")).not.toBeNull();
	});

	test("quick pills switch the focus duration", async () => {
		const { container, plugin } = await openView();
		const pills = container.querySelectorAll(".pmd-pill");

		(pills[2] as HTMLButtonElement).click();
		await Promise.resolve();
		await Promise.resolve();

		expect(plugin.settings.workDuration).toBe(45);
		expect(pills[2].classList.contains("pmd-pill--active")).toBe(true);
	});

	test("breathing start button runs a round", async () => {
		jest.useFakeTimers();
		const { container, plugin } = await openView();
		const breathingBody = container.querySelector(".pmd-mode--breathing") as HTMLElement;
		const buttons = breathingBody.querySelectorAll(".pmd-btn");
		const startButton = buttons[0] as HTMLButtonElement;

		startButton.click();

		expect(plugin.breathingEngine.getState().isRunning).toBe(true);
		plugin.breathingEngine.stop();
	});
});

describe("SidebarView controls", () => {
	beforeAll(() => {
		shimObsidianDom();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	test("pause and resume update the controls", async () => {
		const { container, plugin } = await openView();
		const input = container.querySelector(".pmd-input") as HTMLInputElement;
		input.value = "Task";
		(container.querySelector(".pmd-btn--primary") as HTMLButtonElement).click();

		(container.querySelector(".pmd-btn--secondary") as HTMLButtonElement).click();
		expect(plugin.timerManager.getState().isPaused).toBe(true);
		expect(plugin.notificationManager.notifyTimerPaused).toHaveBeenCalled();

		(container.querySelectorAll(".pmd-btn--primary")[1] as HTMLButtonElement).click();
		expect(plugin.timerManager.getState().isPaused).toBe(false);

		plugin.timerManager.stop();
	});

	test("stop clears the task input and resets the display", async () => {
		const { container, plugin } = await openView();
		const input = container.querySelector(".pmd-input") as HTMLInputElement;
		input.value = "Task";
		(container.querySelector(".pmd-btn--primary") as HTMLButtonElement).click();

		(container.querySelector(".pmd-btn--ghost") as HTMLButtonElement).click();

		expect(plugin.timerManager.getState().isRunning).toBe(false);
		expect(input.value).toBe("");
		expect(container.querySelector(".pmd-time")?.textContent).toBe("25:00");
	});

	test("rejects an out of range duration", async () => {
		const { container, plugin } = await openView();
		const workInput = container.querySelectorAll(".pmd-field__input")[0] as HTMLInputElement;
		const workBefore = plugin.settings.workDuration;

		workInput.value = "500";
		workInput.dispatchEvent(new Event("change"));

		expect(plugin.settings.workDuration).toBe(workBefore);
		expect(workInput.value).toBe(String(workBefore));
	});

	test("saves a valid duration change", async () => {
		const { container, plugin } = await openView();
		const workInput = container.querySelectorAll(".pmd-field__input")[0] as HTMLInputElement;

		workInput.value = "40";
		workInput.dispatchEvent(new Event("change"));
		await Promise.resolve();

		expect(plugin.settings.workDuration).toBe(40);
		expect(plugin.saveSettings).toHaveBeenCalled();
	});

	test("sound toggle flips the setting", async () => {
		const { container, plugin } = await openView();
		const toggle = container.querySelector(".pmd-toggle") as HTMLElement;

		toggle.click();
		await Promise.resolve();

		expect(plugin.settings.soundEnabled).toBe(false);
	});

	test("break session shows the break badge", async () => {
		const { view } = await openView();

		view.updateSessionUI("break", "Task");

		const badge = view.containerEl.querySelector(".pmd-badge") as HTMLElement;
		expect(badge.textContent).toBe("break");
		expect(badge.classList.contains("pmd-badge--break")).toBe(true);
	});

	test("clears the breathing summary when stats are missing", async () => {
		const { view, container } = await openView();

		view.updateStatistics({
			today: { completedSessions: 0, totalMinutes: 0 },
			thisWeek: { completedSessions: 0, totalMinutes: 0 },
			thisMonth: { completedSessions: 0, totalMinutes: 0 },
		});

		expect(container.querySelector(".pmd-breath-stat")?.textContent).toBe("");
	});

	test("reopens without leaking the breathing panel", async () => {
		const { view, plugin } = await openView();
		plugin.breathingEngine.start();

		await view.onOpen();

		expect(view.containerEl.querySelector(".pmd-mode--breathing")?.classList.contains("pmd-mode--hidden")).toBe(false);
		plugin.breathingEngine.stop();
	});

	test("closes cleanly", async () => {
		const { view } = await openView();

		await expect(view.onClose()).resolves.toBeUndefined();
	});
});
