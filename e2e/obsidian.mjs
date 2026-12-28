// Starts the installed Obsidian with its own profile and a temporary vault, and runs code in it.
// It never touches a real vault or an Obsidian that is already running.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const APP = process.env.OBSIDIAN_PATH ?? "/Applications/Obsidian.app/Contents/MacOS/Obsidian";
const root = fileURLToPath(new URL("..", import.meta.url));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function startObsidian({ files, extraPlugins = {} }) {
  const base = await mkdtemp(join(tmpdir(), "bib-opener-e2e-"));
  const vault = join(base, "vault");
  const profile = join(base, "profile");
  const plugins = join(vault, ".obsidian", "plugins");
  await mkdir(join(plugins, "bib-opener"), { recursive: true });
  await mkdir(profile);
  for (const name of ["main.js", "manifest.json", "styles.css"]) {
    await cp(join(root, name), join(plugins, "bib-opener", name));
  }
  for (const [id, code] of Object.entries(extraPlugins)) {
    await mkdir(join(plugins, id));
    const manifest = { id, name: id, version: "0.0.1", minAppVersion: "1.0.0", author: "e2e", description: "e2e" };
    await writeFile(join(plugins, id, "manifest.json"), JSON.stringify(manifest));
    await writeFile(join(plugins, id, "main.js"), code);
  }
  for (const [name, text] of Object.entries(files)) await writeFile(join(vault, name), text);
  await writeFile(
    join(profile, "obsidian.json"),
    JSON.stringify({ updateDisabled: true, vaults: { e2e0000000000001: { path: vault, ts: 1, open: true } } }),
  );

  const child = spawn(APP, [`--user-data-dir=${profile}`, "--remote-debugging-port=0"], { stdio: "ignore" });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const stop = async () => {
    if (child.pid) {
      child.kill();
      await Promise.race([exited, sleep(5000)]);
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      await sleep(300);
    }
    await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };

  try {
    await once(child, "spawn"); // Rejects if Obsidian is not there.
    const socket = await connect(profile, child);
    let id = 0;
    const waiting = new Map();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    };
    const send = (method, params) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 20000);
        waiting.set(++id, (message) => {
          clearTimeout(timer);
          if (message.error) reject(new Error(message.error.message));
          else resolve(message.result);
        });
        socket.send(JSON.stringify({ id, method, params }));
      });
    // Key events only arrive in a focused page, and only one instance can have the real focus.
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    /** Runs a function inside Obsidian. Arguments and result must be JSON. */
    const run = async (fn, ...args) => {
      const helpers = `const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const file = (p) => app.vault.getAbstractFileByPath(p);
        const cm = () => app.workspace.activeLeaf.view.editor.view;`;
      const expression = `(async () => { ${helpers} return (${fn})(...${JSON.stringify(args)}); })()`;
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    await run(async () => {
      while (!window.app?.workspace?.layoutReady) await new Promise((r) => setTimeout(r, 100));
      // Obsidian asks whether to trust a new vault with plugins. The dialog holds the keyboard focus.
      let trust;
      for (let i = 0; i < 50 && !trust; i++) {
        await new Promise((r) => setTimeout(r, 100));
        trust = [...document.querySelectorAll(".modal button")].find((b) => b.textContent.startsWith("Trust"));
      }
      if (!trust) throw new Error("The trust dialog did not appear");
      trust.click();
      await new Promise((r) => setTimeout(r, 300));
      await app.plugins.setEnable(true);
      document.querySelectorAll(".modal-close-button").forEach((b) => b.click());
    });
    const press = async (key, code, keyCode, modifiers = 0, text) => {
      const event = { key, code, windowsVirtualKeyCode: keyCode, modifiers };
      await send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, ...event });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
    };
    const insertText = (text) => send("Input.insertText", { text });
    const screenshot = async (path) => {
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(path, Buffer.from(data, "base64"));
    };
    return { vault, run, press, insertText, screenshot, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

/** The system chooses a free port. Only the new profile says which, so no other Obsidian can be reached. */
async function connect(profile, child) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(`Obsidian exited with code ${child.exitCode}`);
    try {
      const [port] = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n");
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = targets.find((t) => t.type === "page" && t.url.includes("index.html"));
      if (page) {
        const socket = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          socket.onopen = resolve;
          socket.onerror = reject;
        });
        return socket;
      }
    } catch {
      // Not up yet.
    }
    await sleep(200);
  }
  throw new Error("Obsidian did not start");
}
