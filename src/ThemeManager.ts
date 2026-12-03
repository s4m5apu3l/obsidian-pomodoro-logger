import { ThemeId } from "./types";

export interface ThemeOption {
  id: ThemeId;
  label: string;
}

export const THEMES: ThemeOption[] = [
  { id: "carbon", label: "carbon" },
  { id: "light", label: "light" },
  { id: "sand", label: "sand" },
  { id: "terminal", label: "terminal" },
  { id: "ocean", label: "ocean" },
  { id: "plum", label: "plum" },
];

export const THEME_ATTRIBUTE = "data-pmd-theme";

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

export function nextTheme(current: ThemeId): ThemeId {
  const index = THEMES.findIndex((theme) => theme.id === current);
  return THEMES[(index + 1) % THEMES.length].id;
}

export function themeLabel(theme: ThemeId): string {
  return THEMES.find((option) => option.id === theme)?.label ?? theme;
}

export function applyTheme(element: HTMLElement, theme: ThemeId): void {
  element.setAttribute(THEME_ATTRIBUTE, theme);
}
