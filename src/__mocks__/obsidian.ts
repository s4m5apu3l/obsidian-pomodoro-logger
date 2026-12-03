// Mock Obsidian API for testing

export class Plugin {
  app: any;
  manifest: any;

  async loadData(): Promise<any> {
    return {};
  }

  async saveData(data: any): Promise<void> {}

  addCommand(command: any): void {}

  addRibbonIcon(icon: string, title: string, callback: () => void): any {
    return {};
  }

  addSettingTab(tab: any): void {}

  registerView(viewType: string, viewCreator: (leaf: WorkspaceLeaf) => ItemView): void {}

  async onload(): Promise<void> {}

  async onunload(): Promise<void> {}
}

export class Notice {
  constructor(public message: string, public duration?: number) {}
}

export class Vault {
  adapter: any;
}

export class WorkspaceLeaf {
  view: ItemView | null = null;

  async setViewState(state: any): Promise<void> {}
}

export abstract class ItemView {
  app: any;
  leaf: WorkspaceLeaf;
  containerEl: HTMLElement;

  constructor(leaf: WorkspaceLeaf) {
    this.leaf = leaf;
    this.containerEl = document.createElement("div");
  }

  abstract getViewType(): string;
  abstract getDisplayText(): string;
  abstract getIcon(): string;

  async onOpen(): Promise<void> {}
  async onClose(): Promise<void> {}

  onResize(): void {}
}

export abstract class PluginSettingTab {
  containerEl: HTMLElement;

  constructor(public app: any) {
    this.containerEl = document.createElement("div");
  }

  abstract display(): void;
}

export interface MockSettingComponent {
  name: string;
  kind: "text" | "toggle" | "dropdown" | "slider";
  component: any;
}

export class Setting {
  static components: MockSettingComponent[] = [];

  private settingName = "";

  constructor(public containerEl: HTMLElement) {}

  setName(name: string): this {
    this.settingName = name;
    return this;
  }

  setDesc(desc: string): this {
    return this;
  }

  setHeading(): this {
    return this;
  }

  addText(callback: (component: any) => void): this {
    callback(this.createComponent("text"));
    return this;
  }

  addToggle(callback: (component: any) => void): this {
    callback(this.createComponent("toggle"));
    return this;
  }

  addDropdown(callback: (component: any) => void): this {
    callback(this.createComponent("dropdown"));
    return this;
  }

  addSlider(callback: (component: any) => void): this {
    callback(this.createComponent("slider"));
    return this;
  }

  private createComponent(kind: MockSettingComponent["kind"]): any {
    const component: any = {
      value: undefined,
      handler: undefined,
      options: [] as string[],
      setValue(value: unknown) {
        this.value = value;
        return this;
      },
      onChange(handler: (value: any) => unknown) {
        this.handler = handler;
        return this;
      },
      setLimits() {
        return this;
      },
      setDynamicTooltip() {
        return this;
      },
      addOption(value: string) {
        this.options.push(value);
        return this;
      },
    };

    Setting.components.push({ name: this.settingName, kind, component });
    return component;
  }
}

export function setIcon(el: HTMLElement, icon: string): void {
  el.setAttribute("data-icon", icon);
}
