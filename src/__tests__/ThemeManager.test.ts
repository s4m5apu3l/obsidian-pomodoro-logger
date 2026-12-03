import { applyTheme, isThemeId, nextTheme, THEMES, themeLabel } from "../ThemeManager";

describe("ThemeManager", () => {
	test("lists six themes with unique ids", () => {
		const ids = THEMES.map((theme) => theme.id);
		expect(ids).toHaveLength(6);
		expect(new Set(ids).size).toBe(ids.length);
	});

	test("accepts known themes and rejects unknown values", () => {
		expect(isThemeId("carbon")).toBe(true);
		expect(isThemeId("light")).toBe(true);
		expect(isThemeId("nope")).toBe(false);
		expect(isThemeId(null)).toBe(false);
		expect(isThemeId(42)).toBe(false);
	});

	test("cycles through every theme and wraps back", () => {
		let theme = THEMES[0].id;
		const visited = [theme];

		for (let index = 1; index < THEMES.length; index++) {
			theme = nextTheme(theme);
			visited.push(theme);
		}

		expect(new Set(visited).size).toBe(THEMES.length);
		expect(nextTheme(theme)).toBe(THEMES[0].id);
	});

	test("applies the theme as a data attribute", () => {
		const element = document.createElement("div");

		applyTheme(element, "terminal");

		expect(element.getAttribute("data-pmd-theme")).toBe("terminal");
	});

	test("returns a readable label", () => {
		expect(themeLabel("plum")).toBe("plum");
	});
});
