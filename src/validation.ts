// Shared validation utilities

import {
  BreathingSettings,
  DEFAULT_BREATHING,
  DEFAULT_SETTINGS,
  PomodoroSettings,
} from "./types";
import { isThemeId } from "./ThemeManager";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export interface ValidatedSettings {
  settings: PomodoroSettings;
  warnings: string[];
}

/**
 * Validate task name
 * @param taskName Task name to validate
 * @returns Result with void on success or ValidationError on failure
 */
export function validateTaskName(taskName: string): Result<void, ValidationError> {
  const trimmed = taskName.trim();

  if (trimmed.length === 0) {
    return { ok: false, error: new ValidationError("Task name cannot be empty") };
  }

  if (taskName.length > 100) {
    return { ok: false, error: new ValidationError("Task name cannot exceed 100 characters") };
  }

  return { ok: true, value: undefined };
}

/**
 * Truncate task name to maximum length
 * @param taskName Task name to truncate
 * @param maxLength Maximum length (default 100)
 * @returns Truncated task name
 */
export function truncateTaskName(taskName: string, maxLength: number = 100): string {
  if (taskName.length <= maxLength) {
    return taskName;
  }
  return taskName.substring(0, maxLength);
}

function isNumberInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function validateBreathingSettings(raw: unknown, warnings: string[]): BreathingSettings {
  const source = (raw ?? {}) as Partial<BreathingSettings>;
  const result: BreathingSettings = { ...DEFAULT_BREATHING };

  if (isNumberInRange(source.breathsPerRound, 5, 60)) {
    result.breathsPerRound = Math.round(source.breathsPerRound);
  } else if (source.breathsPerRound !== undefined) {
    warnings.push(`Invalid breaths per round (${source.breathsPerRound}), using default`);
  }

  if (isNumberInRange(source.inhaleSeconds, 1, 10)) {
    result.inhaleSeconds = source.inhaleSeconds;
  } else if (source.inhaleSeconds !== undefined) {
    warnings.push(`Invalid inhale duration (${source.inhaleSeconds}), using default`);
  }

  if (isNumberInRange(source.exhaleSeconds, 1, 10)) {
    result.exhaleSeconds = source.exhaleSeconds;
  } else if (source.exhaleSeconds !== undefined) {
    warnings.push(`Invalid exhale duration (${source.exhaleSeconds}), using default`);
  }

  if (source.retentionSeconds === null) {
    result.retentionSeconds = null;
  } else if (isNumberInRange(source.retentionSeconds, 5, 300)) {
    result.retentionSeconds = Math.round(source.retentionSeconds);
  } else if (source.retentionSeconds !== undefined) {
    warnings.push(`Invalid retention limit (${source.retentionSeconds}), hold stays open`);
  }

  if (isNumberInRange(source.recoverySeconds, 5, 60)) {
    result.recoverySeconds = Math.round(source.recoverySeconds);
  } else if (source.recoverySeconds !== undefined) {
    warnings.push(`Invalid recovery duration (${source.recoverySeconds}), using default`);
  }

  if (isNumberInRange(source.rounds, 1, 10)) {
    result.rounds = Math.round(source.rounds);
  } else if (source.rounds !== undefined) {
    warnings.push(`Invalid rounds count (${source.rounds}), using default`);
  }

  if (typeof source.soundCues === "boolean") {
    result.soundCues = source.soundCues;
  }

  if (typeof source.progressiveBreaths === "boolean") {
    result.progressiveBreaths = source.progressiveBreaths;
  }

  return result;
}

/**
 * Validate and sanitize settings
 * @param settings Raw settings from disk
 * @returns Sanitized settings with valid values and human readable warnings
 */
export function validateSettings(settings: unknown): ValidatedSettings {
  const warnings: string[] = [];
  const source = (settings ?? {}) as Partial<PomodoroSettings>;

  let workDuration = DEFAULT_SETTINGS.workDuration;
  if (isNumberInRange(source.workDuration, 1, 120)) {
    workDuration = source.workDuration;
  } else if (source.workDuration !== undefined) {
    warnings.push(`Invalid work duration (${source.workDuration}), using default (25 min)`);
  }

  let breakDuration = DEFAULT_SETTINGS.breakDuration;
  if (isNumberInRange(source.breakDuration, 1, 60)) {
    breakDuration = source.breakDuration;
  } else if (source.breakDuration !== undefined) {
    warnings.push(`Invalid break duration (${source.breakDuration}), using default (5 min)`);
  }

  const soundEnabled =
    typeof source.soundEnabled === "boolean"
      ? source.soundEnabled
      : DEFAULT_SETTINGS.soundEnabled;

  let logFilePath = DEFAULT_SETTINGS.logFilePath;
  if (typeof source.logFilePath === "string" && source.logFilePath.endsWith(".md")) {
    logFilePath = source.logFilePath;
  } else if (source.logFilePath !== undefined) {
    warnings.push(`Invalid log file path (${source.logFilePath}), using default (pomodoro-log.md)`);
  }

  const theme = isThemeId(source.theme) ? source.theme : DEFAULT_SETTINGS.theme;

  const openOnStartup =
    typeof source.openOnStartup === "boolean"
      ? source.openOnStartup
      : DEFAULT_SETTINGS.openOnStartup;

  const openInLeftSidebar =
    typeof source.openInLeftSidebar === "boolean"
      ? source.openInLeftSidebar
      : DEFAULT_SETTINGS.openInLeftSidebar;

  return {
    settings: {
      workDuration,
      breakDuration,
      soundEnabled,
      logFilePath,
      theme,
      openOnStartup,
      openInLeftSidebar,
      breathing: validateBreathingSettings(source.breathing, warnings),
    },
    warnings,
  };
}
