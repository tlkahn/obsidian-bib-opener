/** The small part of the Obsidian API that the plugin uses. The end-to-end check covers the real one. */
export const notices: string[] = [];

export class Notice {
  constructor(message: string) {
    notices.push(message);
  }
}

type KeyHandler = (event: KeyboardEvent) => false | void;

export class Scope {
  readonly keys = new Map<string, KeyHandler>();
  constructor(readonly parent?: unknown) {}
  register(modifiers: string[], key: string, handler: KeyHandler) {
    this.keys.set([...modifiers, key].join("+"), handler);
  }
}

export class TextFileView {
  app = { scope: new Scope() };
  scope: Scope | null = null;
  contentEl = Object.assign(document.createElement("div"), {
    addClass(this: HTMLElement, name: string) {
      this.classList.add(name);
    },
  });
  file: { basename: string; name: string } | null = null;
  requestSave = () => {};
  ephemeral: unknown[] = [];
  constructor(readonly leaf: unknown) {}
  async onClose() {}
  setEphemeralState(state: unknown) {
    this.ephemeral.push(state);
  }
}

export class FuzzySuggestModal {
  static opened: FuzzySuggestModal[] = [];
  constructor(readonly app: unknown) {}
  setPlaceholder(_text: string) {}
  open() {
    FuzzySuggestModal.opened.push(this);
  }
}

export interface Command {
  id: string;
  name: string;
  checkCallback(checking: boolean): boolean | void;
}

export class Plugin {
  readonly commands = new Map<string, Command>();
  constructor(
    readonly app: unknown,
    readonly manifest: { name: string },
  ) {}
  addCommand(command: Command) {
    this.commands.set(command.id, command);
  }
  registerView(_type: string, _create: (leaf: unknown) => unknown) {}
  registerExtensions(_extensions: string[], _type: string) {}
  readonly settingTabs: PluginSettingTab[] = [];
  addSettingTab(tab: PluginSettingTab) {
    this.settingTabs.push(tab);
  }
  data: unknown = null;
  async loadData(): Promise<unknown> {
    return this.data;
  }
  async saveData(data: unknown) {
    this.data = structuredClone(data);
  }
}

export class PluginSettingTab {
  containerEl = Object.assign(document.createElement("div"), { empty() {} });
  constructor(
    readonly app: unknown,
    readonly plugin: unknown,
  ) {}
  display() {}
  hide() {}
}

export class Toggle {
  value = false;
  change: (value: boolean) => unknown = () => {};
  setValue(value: boolean) {
    this.value = value;
    return this;
  }
  onChange(change: (value: boolean) => unknown) {
    this.change = change;
    return this;
  }
}

export class Setting {
  static toggles = new Map<string, Toggle>();
  private name = "";
  constructor(_container: HTMLElement) {}
  setName(name: string) {
    this.name = name;
    return this;
  }
  setDesc(_text: string) {
    return this;
  }
  addToggle(build: (toggle: Toggle) => unknown) {
    const toggle = new Toggle();
    Setting.toggles.set(this.name, toggle);
    build(toggle);
    return this;
  }
}
