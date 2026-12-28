/** The small part of the Obsidian API that the plugin uses. The end-to-end check covers the real one. */
export const notices: string[] = [];

export class Notice {
  constructor(message: string) {
    notices.push(message);
  }
}

export class TextFileView {
  contentEl = Object.assign(document.createElement("div"), {
    addClass(this: HTMLElement, name: string) {
      this.classList.add(name);
    },
  });
  file: { basename: string } | null = null;
  requestSave = () => {};
  ephemeral: unknown[] = [];
  constructor(readonly leaf: unknown) {}
  async onClose() {}
  setEphemeralState(state: unknown) {
    this.ephemeral.push(state);
  }
}

export class Plugin {
  constructor(
    readonly app: unknown,
    readonly manifest: { name: string },
  ) {}
  registerView(_type: string, _create: (leaf: unknown) => unknown) {}
  registerExtensions(_extensions: string[], _type: string) {}
}
