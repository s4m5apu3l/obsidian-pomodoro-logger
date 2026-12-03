import { SessionData } from "./types";
import { LogParser } from "./LogParser";
import { Result } from "./validation";

// Minimal vault surface LogManager needs (real Obsidian vault in production, fake in tests)
export interface VaultAdapter {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, data: string): Promise<void>;
  append(path: string, data: string): Promise<void>;
}

// Error types for LogManager
export class LogError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "LogError";
  }
}

export class LogManager {
  private logFilePath: string;
  private vault: VaultAdapter;
  private headerChecked = false;

  constructor(vault: VaultAdapter, logFilePath: string) {
    this.vault = vault;
    this.logFilePath = logFilePath;
  }

  // Append a session to the log
  async appendSession(session: SessionData): Promise<Result<void, LogError>> {
    try {
      const ensureResult = await this.ensureLogFileReady();
      if (!ensureResult.ok) {
        return ensureResult;
      }

      const newRow = LogParser.formatSession(session) + "\n";
      await this.vault.append(this.logFilePath, newRow);

      return { ok: true, value: undefined };
    } catch (error) {
      console.error("LogManager: Failed to append session", error);
      return {
        ok: false,
        error: new LogError("Failed to append session to log", error),
      };
    }
  }

  // Read all sessions from the log
  async readAllSessions(): Promise<SessionData[]> {
    try {
      const exists = await this.vault.exists(this.logFilePath);

      if (!exists) {
        return [];
      }

      const content = await this.vault.read(this.logFilePath);
      return LogParser.parseLogFile(content);
    } catch (error) {
      console.error("LogManager: Failed to read sessions", error);
      return [];
    }
  }

  // Read sessions within a date range
  async readSessionsInRange(startDate: Date, endDate: Date): Promise<SessionData[]> {
    const allSessions = await this.readAllSessions();

    const startStr = startDate.toISOString().split("T")[0];
    const endStr = endDate.toISOString().split("T")[0];

    return allSessions.filter((session) => {
      return session.date >= startStr && session.date <= endStr;
    });
  }

  // Ensure the log file exists and its header knows the Type column
  private async ensureLogFileReady(): Promise<Result<void, LogError>> {
    try {
      const exists = await this.vault.exists(this.logFilePath);

      if (!exists) {
        await this.vault.write(this.logFilePath, LogParser.formatHeader() + "\n");
        this.headerChecked = true;
        return { ok: true, value: undefined };
      }

      if (!this.headerChecked) {
        this.headerChecked = true;
        const content = await this.vault.read(this.logFilePath);
        const migrated = this.migrateHeader(content);
        const base = migrated ?? content;

        if (migrated !== null || !base.endsWith("\n")) {
          await this.vault.write(this.logFilePath, base.endsWith("\n") ? base : base + "\n");
        }
      }

      return { ok: true, value: undefined };
    } catch (error) {
      console.error("LogManager: Failed to prepare log file", error);
      return {
        ok: false,
        error: new LogError("Failed to create log file", error),
      };
    }
  }

  // Rewrite only the table header of a log written by an older plugin version
  private migrateHeader(content: string): string | null {
    const lines = content.split("\n");
    const headerIndex = lines.findIndex((line) => line.trim().startsWith("| Date"));

    if (headerIndex === -1 || lines[headerIndex].includes("Type")) {
      return null;
    }

    const separatorIndex = headerIndex + 1;
    if (
      separatorIndex >= lines.length ||
      !lines[separatorIndex].trim().startsWith("| ---")
    ) {
      return null;
    }

    return [
      ...lines.slice(0, headerIndex),
      ...LogParser.formatHeader().split("\n"),
      ...lines.slice(separatorIndex + 1),
    ].join("\n");
  }
}
