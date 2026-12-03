import { App, PluginSettingTab, Setting } from "obsidian";
import { DEFAULT_BREATHING } from "./types";
import { THEMES } from "./ThemeManager";
import type PomodoroPlugin from "./main";

export class PomodoroSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: PomodoroPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("Timer").setHeading();

    new Setting(containerEl)
      .setName("Focus duration")
      .setDesc("Length of a work session in minutes (1-120).")
      .addText((text) =>
        text.setValue(String(this.plugin.settings.workDuration)).onChange(async (value) => {
          const duration = Number(value);
          if (!Number.isFinite(duration) || duration < 1 || duration > 120) {
            return;
          }
          this.plugin.settings.workDuration = Math.round(duration);
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Break duration")
      .setDesc("Length of a break in minutes (1-60).")
      .addText((text) =>
        text.setValue(String(this.plugin.settings.breakDuration)).onChange(async (value) => {
          const duration = Number(value);
          if (!Number.isFinite(duration) || duration < 1 || duration > 60) {
            return;
          }
          this.plugin.settings.breakDuration = Math.round(duration);
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Sound")
      .setDesc("Play a tone when a session ends and during breathing phases.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.soundEnabled).onChange(async (value) => {
          this.plugin.settings.soundEnabled = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Open sidebar on startup")
      .setDesc("Reveal the timer when Obsidian opens. Off keeps startup quiet.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.openOnStartup).onChange(async (value) => {
          this.plugin.settings.openOnStartup = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Open in left sidebar")
      .setDesc("Place the timer tab in the left sidebar and pin it there.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.openInLeftSidebar).onChange(async (value) => {
          this.plugin.settings.openInLeftSidebar = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl).setName("Appearance").setHeading();

    new Setting(containerEl)
      .setName("Theme")
      .setDesc("Colour preset for the timer sidebar.")
      .addDropdown((dropdown) => {
        THEMES.forEach((theme) => dropdown.addOption(theme.id, theme.label));
        dropdown.setValue(this.plugin.settings.theme).onChange(async (value) => {
          await this.plugin.setTheme(value as typeof this.plugin.settings.theme);
        });
      });

    new Setting(containerEl).setName("Wim Hof breathing").setHeading();

    new Setting(containerEl)
      .setName("Breaths per round")
      .setDesc(`Deep breaths before the retention hold (default ${DEFAULT_BREATHING.breathsPerRound}).`)
      .addSlider((slider) =>
        slider
          .setLimits(5, 60, 1)
          .setValue(this.plugin.settings.breathing.breathsPerRound)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.breathing.breathsPerRound = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Rounds")
      .setDesc(`Rounds per session (default ${DEFAULT_BREATHING.rounds}).`)
      .addSlider((slider) =>
        slider
          .setLimits(1, 10, 1)
          .setValue(this.plugin.settings.breathing.rounds)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.breathing.rounds = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Breath pace")
      .setDesc("Seconds for one inhale and one exhale.")
      .addSlider((slider) =>
        slider
          .setLimits(1, 6, 1)
          .setValue(this.plugin.settings.breathing.inhaleSeconds)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.breathing.inhaleSeconds = value;
            this.plugin.settings.breathing.exhaleSeconds = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Retention limit")
      .setDesc("Seconds for the retention hold. Set 0 to hold until you tap done.")
      .addSlider((slider) =>
        slider
          .setLimits(0, 180, 5)
          .setValue(this.plugin.settings.breathing.retentionSeconds ?? 0)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.breathing.retentionSeconds = value === 0 ? null : value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Recovery breath")
      .setDesc("Seconds to hold after the retention (default 15).")
      .addSlider((slider) =>
        slider
          .setLimits(5, 60, 1)
          .setValue(this.plugin.settings.breathing.recoverySeconds)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.breathing.recoverySeconds = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Breathing cues")
      .setDesc("Short tone on every phase change.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.breathing.soundCues).onChange(async (value) => {
          this.plugin.settings.breathing.soundCues = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Progressive breaths")
      .setDesc("Advanced variant: add ten breaths every round (30, 40, 50).")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.breathing.progressiveBreaths)
          .onChange(async (value) => {
            this.plugin.settings.breathing.progressiveBreaths = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Practice seated or lying down")
      .setDesc("The method can cause light-headedness. Never practice in or near water, or while driving.");

    new Setting(containerEl).setName("Journal").setHeading();

    new Setting(containerEl)
      .setName("Log file")
      .setDesc("Markdown file that stores sessions, relative to the vault root.")
      .addText((text) =>
        text.setValue(this.plugin.settings.logFilePath).onChange(async (value) => {
          const path = value.trim();
          if (!path.endsWith(".md")) {
            return;
          }
          this.plugin.settings.logFilePath = path;
          await this.plugin.saveSettings();
        }),
      );
  }
}
