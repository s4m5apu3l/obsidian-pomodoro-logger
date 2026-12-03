import { Setting } from "obsidian";
import { PomodoroSettingTab } from "../SettingsTab";
import { DEFAULT_BREATHING, DEFAULT_SETTINGS, PomodoroSettings } from "../types";
import { shimObsidianDom } from "../__test_helpers__/dom";

function createPluginStub() {
	const settings: PomodoroSettings = {
		...DEFAULT_SETTINGS,
		breathing: { ...DEFAULT_BREATHING },
	};
	const saveSettings = jest.fn(async () => undefined);
	const setTheme = jest.fn(async (theme: PomodoroSettings["theme"]) => {
		settings.theme = theme;
		await saveSettings();
	});

	return { settings, saveSettings, setTheme };
}

function findComponent(name: string) {
	const entry = (Setting as any).components.find((item: any) => item.name === name);
	if (!entry) {
		throw new Error(`Setting component not found: ${name}`);
	}
	return entry.component;
}

describe("PomodoroSettingTab", () => {
	let plugin: ReturnType<typeof createPluginStub>;
	let tab: PomodoroSettingTab;

	beforeAll(() => {
		shimObsidianDom();
	});

	beforeEach(() => {
		(Setting as any).components = [];
		plugin = createPluginStub();
		tab = new PomodoroSettingTab({} as any, plugin as any);
	});

	test("renders every setting section", () => {
		tab.display();

		const names = (Setting as any).components.map((item: any) => item.name);
		expect(names).toEqual(
			expect.arrayContaining([
				"Focus duration",
				"Break duration",
				"Sound",
				"Open sidebar on startup",
				"Open in left sidebar",
				"Theme",
				"Breaths per round",
				"Rounds",
				"Breath pace",
				"Retention limit",
				"Recovery breath",
				"Breathing cues",
				"Progressive breaths",
				"Log file",
			]),
		);
	});

	test("saves a valid focus duration and ignores junk", async () => {
		tab.display();
		const focus = findComponent("Focus duration");

		await focus.handler("100");
		expect(plugin.settings.workDuration).toBe(100);
		expect(plugin.saveSettings).toHaveBeenCalledTimes(1);

		await focus.handler("999");
		await focus.handler("abc");
		expect(plugin.settings.workDuration).toBe(100);
		expect(plugin.saveSettings).toHaveBeenCalledTimes(1);
	});

	test("saves a valid break duration", async () => {
		tab.display();
		const breakDuration = findComponent("Break duration");

		await breakDuration.handler("10");
		expect(plugin.settings.breakDuration).toBe(10);
	});

	test("toggles sound", async () => {
		tab.display();

		await findComponent("Sound").handler(false);
		expect(plugin.settings.soundEnabled).toBe(false);
	});

	test("changes the theme through the plugin", async () => {
		tab.display();
		const theme = findComponent("Theme");

		expect(theme.options).toHaveLength(6);
		await theme.handler("plum");

		expect(plugin.setTheme).toHaveBeenCalledWith("plum");
		expect(plugin.settings.theme).toBe("plum");
	});

	test("updates breathing sliders", async () => {
		tab.display();

		await findComponent("Breaths per round").handler(20);
		await findComponent("Rounds").handler(4);
		await findComponent("Breath pace").handler(3);
		await findComponent("Recovery breath").handler(20);

		expect(plugin.settings.breathing.breathsPerRound).toBe(20);
		expect(plugin.settings.breathing.rounds).toBe(4);
		expect(plugin.settings.breathing.inhaleSeconds).toBe(3);
		expect(plugin.settings.breathing.exhaleSeconds).toBe(3);
		expect(plugin.settings.breathing.recoverySeconds).toBe(20);
	});

	test("reads a zero retention limit as unlimited", async () => {
		tab.display();
		const retention = findComponent("Retention limit");

		await retention.handler(0);
		expect(plugin.settings.breathing.retentionSeconds).toBeNull();

		await retention.handler(30);
		expect(plugin.settings.breathing.retentionSeconds).toBe(30);
	});

	test("toggles breathing cues", async () => {
		tab.display();

		await findComponent("Breathing cues").handler(false);
		expect(plugin.settings.breathing.soundCues).toBe(false);
	});

	test("toggles progressive breaths", async () => {
		tab.display();

		await findComponent("Progressive breaths").handler(true);
		expect(plugin.settings.breathing.progressiveBreaths).toBe(true);
	});

	test("toggles startup opening", async () => {
		tab.display();

		await findComponent("Open sidebar on startup").handler(true);
		expect(plugin.settings.openOnStartup).toBe(true);
	});

	test("toggles the left sidebar placement", async () => {
		tab.display();

		await findComponent("Open in left sidebar").handler(false);
		expect(plugin.settings.openInLeftSidebar).toBe(false);
	});

	test("only accepts a markdown log path", async () => {
		tab.display();
		const logFile = findComponent("Log file");

		await logFile.handler("notes.txt");
		expect(plugin.settings.logFilePath).toBe("pomodoro-log.md");

		await logFile.handler("journal/pomodoro.md");
		expect(plugin.settings.logFilePath).toBe("journal/pomodoro.md");
	});
});
