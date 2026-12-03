import {
  BreathingStatistics,
  PeriodStats,
  SessionData,
  Statistics,
} from "./types";

export class StatisticsCalculator {
  /**
   * Calculate focus statistics from session data
   * @param sessions Array of session data
   * @returns Statistics for today, this week, and this month
   */
  static calculate(sessions: SessionData[]): Statistics {
    const focusSessions = this.filterCompleted(sessions).filter((session) =>
      this.isFocusSession(session),
    );

    return {
      today: this.periodStats(focusSessions, this.getStartOfDay()),
      thisWeek: this.periodStats(focusSessions, this.getStartOfWeek()),
      thisMonth: this.periodStats(focusSessions, this.getStartOfMonth()),
    };
  }

  /**
   * Calculate breathing statistics from session data
   * @param sessions Array of session data
   * @returns Breathing statistics for today, this week, and this month
   */
  static calculateBreathing(sessions: SessionData[]): BreathingStatistics {
    const breathingSessions = this.filterCompleted(sessions).filter(
      (session) => session.sessionType === "breathing",
    );

    return {
      today: this.periodStats(breathingSessions, this.getStartOfDay()),
      thisWeek: this.periodStats(breathingSessions, this.getStartOfWeek()),
      thisMonth: this.periodStats(breathingSessions, this.getStartOfMonth()),
    };
  }

  /**
   * Filter sessions by date range
   * @param sessions Array of sessions
   * @param startDate Start date (inclusive)
   * @param endDate End date (inclusive)
   * @returns Filtered sessions
   */
  static filterByDate(
    sessions: SessionData[],
    startDate: Date,
    endDate: Date,
  ): SessionData[] {
    return sessions.filter((session) => {
      const [year, month, day] = session.date.split("-").map(Number);
      const sessionDate = new Date(year, month - 1, day);
      return sessionDate >= startDate && sessionDate <= endDate;
    });
  }

  /**
   * Filter only completed sessions
   * @param sessions Array of sessions
   * @returns Only sessions with status "completed"
   */
  static filterCompleted(sessions: SessionData[]): SessionData[] {
    return sessions.filter((session) => session.status === "completed");
  }

  /**
   * Sum duration of sessions
   * @param sessions Array of sessions
   * @returns Total duration in minutes
   */
  static sumDuration(sessions: SessionData[]): number {
    return sessions.reduce((sum, session) => sum + session.duration, 0);
  }

  /**
   * Get start of day (00:00:00)
   * @param date Reference date (defaults to now)
   * @returns Date at start of day
   */
  static getStartOfDay(date: Date = new Date()): Date {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    return result;
  }

  /**
   * Get start of week (Monday 00:00:00)
   * @param date Reference date (defaults to now)
   * @returns Date at start of week
   */
  static getStartOfWeek(date: Date = new Date()): Date {
    const result = new Date(date);
    const day = result.getDay();

    // Sunday is 0, Monday is 1, so Sunday moves back six days
    const daysToSubtract = day === 0 ? 6 : day - 1;

    result.setDate(result.getDate() - daysToSubtract);
    result.setHours(0, 0, 0, 0);
    return result;
  }

  /**
   * Get start of month (1st day 00:00:00)
   * @param date Reference date (defaults to now)
   * @returns Date at start of month
   */
  static getStartOfMonth(date: Date = new Date()): Date {
    const result = new Date(date);
    result.setDate(1);
    result.setHours(0, 0, 0, 0);
    return result;
  }

  // Legacy rows have no type and count as focus sessions
  private static isFocusSession(session: SessionData): boolean {
    return session.sessionType !== "break" && session.sessionType !== "breathing";
  }

  private static periodStats(sessions: SessionData[], startDate: Date): PeriodStats {
    const inPeriod = this.filterByDate(sessions, startDate, new Date());
    return {
      completedSessions: inPeriod.length,
      totalMinutes: this.sumDuration(inPeriod),
    };
  }
}
