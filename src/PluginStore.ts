import { PomodoroSettings, SessionData, StoredTimerState } from "./types";

export interface PluginData {
  settings?: unknown;
  timerState?: StoredTimerState;
  pendingSession?: SessionData;
}

export interface PluginDataIO {
  load(): Promise<PluginData | null>;
  save(data: PluginData): Promise<void>;
}

export type PluginDataPatch = {
  settings?: PomodoroSettings;
  timerState?: StoredTimerState;
  pendingSession?: SessionData;
};

/**
 * Single owner of the plugin data.json file.
 * Every write persists the whole in-memory snapshot, so one update can never
 * erase keys written by another (settings, timer state, pending session).
 */
export class PluginStore {
  private data: PluginData = {};
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private readonly io: PluginDataIO) {}

  async load(): Promise<PluginData> {
    const loaded = await this.io.load();
    this.data = loaded ?? {};
    return this.data;
  }

  get(): PluginData {
    return this.data;
  }

  async update(patch: PluginDataPatch): Promise<void> {
    this.data = { ...this.data, ...patch };
    await this.persist();
  }

  async removeTimerState(): Promise<void> {
    const next = { ...this.data };
    delete next.timerState;
    this.data = next;
    await this.persist();
  }

  async removePendingSession(): Promise<void> {
    const next = { ...this.data };
    delete next.pendingSession;
    this.data = next;
    await this.persist();
  }

  private async persist(): Promise<void> {
    const snapshot = this.data;
    const write = this.writeChain.then(() => this.io.save(snapshot));
    this.writeChain = write.catch(() => undefined);
    await write;
  }
}
