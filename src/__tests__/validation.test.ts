import { validateSettings, validateTaskName, truncateTaskName } from "../validation";
import { DEFAULT_BREATHING, DEFAULT_SETTINGS } from "../types";

describe("validation", () => {
	describe("validateTaskName", () => {
		test("accepts a normal name", () => {
			expect(validateTaskName("Deep work").ok).toBe(true);
		});

		test("rejects an empty name", () => {
			const result = validateTaskName("   ");
			expect(result.ok).toBe(false);
			if (!result.ok) {
				expect(result.error.message).toContain("empty");
			}
		});

		test("rejects names longer than 100 characters", () => {
			expect(validateTaskName("a".repeat(101)).ok).toBe(false);
		});
	});

	describe("truncateTaskName", () => {
		test("keeps short names untouched", () => {
			expect(truncateTaskName("short")).toBe("short");
		});

		test("cuts long names to the limit", () => {
			expect(truncateTaskName("a".repeat(120))).toHaveLength(100);
		});
	});

	describe("validateSettings", () => {
		test("fills defaults for missing settings without warnings", () => {
			const { settings, warnings } = validateSettings(undefined);

			expect(warnings).toHaveLength(0);
			expect(settings).toEqual(DEFAULT_SETTINGS);
		});

		test("keeps valid values", () => {
			const { settings, warnings } = validateSettings({
				workDuration: 50,
				breakDuration: 10,
				soundEnabled: false,
				logFilePath: "custom.md",
				theme: "ocean",
			});

			expect(warnings).toHaveLength(0);
			expect(settings.workDuration).toBe(50);
			expect(settings.breakDuration).toBe(10);
			expect(settings.soundEnabled).toBe(false);
			expect(settings.logFilePath).toBe("custom.md");
			expect(settings.theme).toBe("ocean");
		});

		test("replaces out of range durations and reports warnings", () => {
			const { settings, warnings } = validateSettings({
				workDuration: 500,
				breakDuration: 0,
			});

			expect(settings.workDuration).toBe(25);
			expect(settings.breakDuration).toBe(5);
			expect(warnings.length).toBeGreaterThanOrEqual(2);
		});

		test("falls back to a safe log path", () => {
			const { settings, warnings } = validateSettings({ logFilePath: "notes.txt" });

			expect(settings.logFilePath).toBe("pomodoro-log.md");
			expect(warnings).toHaveLength(1);
		});

		test("falls back to the default theme", () => {
			expect(validateSettings({ theme: "neon" as never }).settings.theme).toBe("carbon");
		});

		test("keeps booleans for startup opening and progressive breaths", () => {
			const { settings } = validateSettings({
				openOnStartup: true,
				breathing: { progressiveBreaths: true },
			});

			expect(settings.openOnStartup).toBe(true);
			expect(settings.breathing.progressiveBreaths).toBe(true);
		});

		test("defaults startup opening to off", () => {
			expect(validateSettings({}).settings.openOnStartup).toBe(false);
		});

		test("defaults to the left sidebar", () => {
			expect(validateSettings({}).settings.openInLeftSidebar).toBe(true);
		});

		test("sanitizes breathing settings", () => {
			const { settings, warnings } = validateSettings({
				breathing: {
					breathsPerRound: 500,
					inhaleSeconds: 0,
					exhaleSeconds: 3,
					retentionSeconds: null,
					recoverySeconds: 900,
					rounds: 99,
					soundCues: false,
				},
			});

			expect(settings.breathing.breathsPerRound).toBe(DEFAULT_BREATHING.breathsPerRound);
			expect(settings.breathing.inhaleSeconds).toBe(DEFAULT_BREATHING.inhaleSeconds);
			expect(settings.breathing.exhaleSeconds).toBe(3);
			expect(settings.breathing.retentionSeconds).toBeNull();
			expect(settings.breathing.recoverySeconds).toBe(DEFAULT_BREATHING.recoverySeconds);
			expect(settings.breathing.rounds).toBe(DEFAULT_BREATHING.rounds);
			expect(settings.breathing.soundCues).toBe(false);
			expect(warnings.length).toBeGreaterThanOrEqual(4);
		});

		test("handles a null settings object", () => {
			expect(validateSettings(null).settings).toEqual(DEFAULT_SETTINGS);
		});
	});
});
