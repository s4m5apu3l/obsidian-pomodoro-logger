// Core data models for the Enhanced Pomodoro Timer

export type TimerSessionType = "work" | "break";
export type SessionType = TimerSessionType | "breathing";
export type SessionStatus = "completed" | "incomplete";
export type ThemeId = "carbon" | "light" | "sand" | "terminal" | "ocean" | "plum";
export type ViewMode = "focus" | "breathing";

export interface TimerState {
  isRunning: boolean;
  isPaused: boolean;
  remainingSeconds: number;
  totalSeconds: number;
  taskName: string;
  startTime: Date | null;
  pauseStartTime: Date | null;
  sessionType: TimerSessionType;
}

export interface PersistedTimerState
  extends Omit<TimerState, "startTime" | "pauseStartTime"> {
  startTime: string | null;
  pauseStartTime: string | null;
}

export interface StoredTimerState {
  state: PersistedTimerState;
  timestamp: number;
}

export interface SessionData {
  date: string;          // YYYY-MM-DD
  startTime: string;     // HH:MM:SS
  endTime: string;       // HH:MM:SS
  duration: number;      // in minutes
  taskName: string;
  status: SessionStatus;
  sessionType?: SessionType;
}

export interface BreathingSettings {
  breathsPerRound: number;         // deep breaths before the hold
  progressiveBreaths: boolean;     // add ten breaths every round (30, 40, 50)
  inhaleSeconds: number;           // paced inhale
  exhaleSeconds: number;           // relaxed exhale
  retentionSeconds: number | null; // null keeps the hold open until the user taps done
  recoverySeconds: number;         // recovery breath hold
  rounds: number;                  // rounds per session
  soundCues: boolean;              // tone on every phase change
}

export interface PomodoroSettings {
  workDuration: number;      // minutes (default 25)
  breakDuration: number;     // minutes (default 5)
  soundEnabled: boolean;     // default true
  logFilePath: string;       // default "pomodoro-log.md"
  theme: ThemeId;            // sidebar skin
  openOnStartup: boolean;    // reveal the sidebar when Obsidian starts
  openInLeftSidebar: boolean; // open the view in the left sidebar instead of the right one
  breathing: BreathingSettings;
}

export interface Statistics {
  today: PeriodStats;
  thisWeek: PeriodStats;
  thisMonth: PeriodStats;
}

export interface PeriodStats {
  completedSessions: number;
  totalMinutes: number;
}

export interface BreathingStatistics {
  today: PeriodStats;
  thisWeek: PeriodStats;
  thisMonth: PeriodStats;
}

export interface NotificationSettings {
  soundEnabled: boolean;
}

export const DEFAULT_BREATHING: BreathingSettings = {
  breathsPerRound: 30,
  progressiveBreaths: false,
  inhaleSeconds: 2,
  exhaleSeconds: 2,
  retentionSeconds: null,
  recoverySeconds: 15,
  rounds: 3,
  soundCues: true,
};

export const DEFAULT_SETTINGS: PomodoroSettings = {
  workDuration: 25,
  breakDuration: 5,
  soundEnabled: true,
  logFilePath: "pomodoro-log.md",
  theme: "carbon",
  openOnStartup: false,
  openInLeftSidebar: true,
  breathing: { ...DEFAULT_BREATHING },
};
