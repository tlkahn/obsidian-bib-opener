// End-to-end check: npm run e2e. Needs a desktop Obsidian. Two instances run side by side.
import assert from "node:assert/strict";
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { startObsidian } from "./obsidian.mjs";

const BIB = "@article{knuth1984,\n  title = {Literate Programming},\n  year = 1984\n}\n";
const META = 4;
let failed = 0;

async function check(name, body) {
  try {
    await body();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${String(error.message).split("\n").slice(0, 12).join("\n      ")}`);
  }
}

async function mainCases() {
  const files = {
    "refs.bib": BIB,
    "crlf.bib": BIB.replaceAll("\n", "\r\n"),
    "mixed.bib": "@misc{a,\r\n}\n",
    "other.bib": "@misc{other,\n}\n",
    "note.md": "[[refs.bib]]\n",
    "entries.bib": "@misc{a,\n}\n\n@book{knuth:84,\n  title = {{TeX}book},\n  author = {Knuth, Donald},\n  year = 1984\n}\n",
    "long.bib": `@misc{k,\n  title = {${"word ".repeat(200)}}\n}\n`,
    "link.md": "[[entries.bib#knuth:84]]\n",
  };
  const o = await startObsidian({ files });
  const disk = (name) => readFile(join(o.vault, name), "utf8");
  const open = (name, state) =>
    o.run(async (n, s) => app.workspace.getLeaf(false).openFile(file(n), { active: true, eState: s }), name, state);
  try {
    await o.run(() => app.plugins.enablePlugin("bib-opener"));

    await check("a link opens the file in the editor view, and opening does not write", async () => {
      const before = (await stat(join(o.vault, "refs.bib"))).mtimeMs;
      const seen = await o.run(async () => {
        await app.workspace.openLinkText("refs.bib", "note.md");
        await sleep(2500);
        const { view } = app.workspace.activeLeaf;
        return { type: view.getViewType(), text: view.getViewData(), title: view.getDisplayText() };
      });
      assert.deepEqual(seen, { type: "bib-opener", text: BIB, title: "refs" });
      assert.equal((await stat(join(o.vault, "refs.bib"))).mtimeMs, before);
    });

    await check("typed text is saved by itself", async () => {
      await open("refs.bib", { focus: true });
      await o.insertText("% note ");
      await o.run(() => sleep(2600));
      assert.equal(await disk("refs.bib"), "% note " + BIB);
    });

    await check("undo reaches the disk too", async () => {
      await o.press("z", "KeyZ", 90, META);
      await o.run(() => sleep(2600));
      assert.equal(await disk("refs.bib"), BIB);
    });

    await check("CRLF and mixed files keep their line endings after an edit", async () => {
      for (const name of ["crlf.bib", "mixed.bib"]) {
        await open(name, { focus: true });
        await o.insertText("%");
        await o.run(() => app.workspace.activeLeaf.view.save());
        assert.equal(await disk(name), "%" + files[name]);
      }
    });

    await check("switching files saves the first and undo cannot leak into the second", async () => {
      await open("refs.bib", { focus: true });
      await o.insertText("X");
      await open("other.bib", { focus: true });
      await o.press("z", "KeyZ", 90, META);
      await o.run(() => sleep(300));
      assert.equal(await disk("refs.bib"), "X" + BIB);
      assert.equal(await disk("other.bib"), files["other.bib"]);
      assert.equal(await o.run(() => cm().state.doc.toString()), files["other.bib"]);
    });

    await check("an external change is merged into unsaved edits and keeps the cursor", async () => {
      await open("other.bib", { line: 1, focus: true });
      await o.insertText("% mine");
      await writeFile(join(o.vault, "other.bib"), files["other.bib"] + "% theirs\n");
      await o.run(() => sleep(3500));
      const expected = "@misc{other,\n% mine}\n% theirs\n";
      assert.equal(await disk("other.bib"), expected);
      const seen = await o.run(() => ({ text: cm().state.doc.toString(), head: cm().state.selection.main.head }));
      assert.deepEqual(seen, { text: expected, head: "@misc{other,\n% mine".length });
    });

    await check("undo after an external change cannot damage another entry", async () => {
      const entry = (key, year) => `@book{${key},\n year={${year}}\n}\n`;
      await writeFile(join(o.vault, "other.bib"), entry("a", 2023));
      await o.run(() => sleep(500));
      await open("other.bib", { line: 1, focus: true });
      await o.press("Delete", "Delete", 46);
      await o.run(() => app.workspace.activeLeaf.view.save());
      const synced = `% sync\n${await disk("other.bib")}${entry("b", 2024)}`;
      await writeFile(join(o.vault, "other.bib"), synced);
      await o.run(() => sleep(1000));
      await o.press("z", "KeyZ", 90, META);
      await o.run(() => app.workspace.activeLeaf.view.save());
      assert.equal(await disk("other.bib"), synced);
    });

    await check("typing at the end of a CRLF line in a mixed file keeps the line break whole", async () => {
      await writeFile(join(o.vault, "mixed.bib"), files["mixed.bib"]);
      await o.run(() => sleep(500));
      await open("mixed.bib", { focus: true });
      await o.press("End", "End", 35);
      await o.insertText("Z");
      await o.run(() => app.workspace.activeLeaf.view.save());
      assert.equal(await disk("mixed.bib"), "@misc{a,Z\r\n}\n");
      await writeFile(join(o.vault, "mixed.bib"), "%" + files["mixed.bib"]);
      await o.run(() => sleep(500));
    });

    await check("closing the tab saves pending edits", async () => {
      await open("mixed.bib", { line: 0, focus: true });
      await o.insertText("Y");
      await o.run(async () => {
        app.workspace.activeLeaf.detach();
        await sleep(500);
      });
      assert.equal(await disk("mixed.bib"), "Y%" + files["mixed.bib"]);
    });

    await check("Cmd+F opens the search panel", async () => {
      await open("crlf.bib", { focus: true });
      await o.press("f", "KeyF", 70, META);
      assert.equal(await o.run(() => !!document.querySelector(".bib-opener-view .cm-search")), true);
      if (process.env.E2E_SHOTS) await o.screenshot(join(process.env.E2E_SHOTS, "search.png"));
      await o.press("Escape", "Escape", 27);
      assert.equal(await o.run(() => !!document.querySelector(".bib-opener-view .cm-search")), false);
    });

    await check("syntax colours come from the theme", async () => {
      await writeFile(join(o.vault, "refs.bib"), `% note\n${BIB}`);
      await o.run(() => sleep(500));
      await open("refs.bib", { focus: true });
      await o.run(() => sleep(300));
      if (process.env.E2E_SHOTS) await o.screenshot(join(process.env.E2E_SHOTS, "syntax.png"));
      const seen = await o.run(() => {
        const probe = document.body.createDiv();
        const resolve = (name) => {
          probe.style.color = `var(${name})`;
          return getComputedStyle(probe).color;
        };
        const color = (text) => {
          const span = [...cm().contentDOM.querySelectorAll(".cm-line span")].find((s) => s.textContent === text);
          return span ? getComputedStyle(span).color : `no token ${text}`;
        };
        const seen = {
          comment: [color("% note"), resolve("--code-comment")],
          type: [color("@article"), resolve("--code-keyword")],
          key: [color("knuth1984"), resolve("--code-function")],
          field: [color("title"), resolve("--code-property")],
          string: [color("{Literate Programming}"), resolve("--code-string")],
          number: [color("1984"), resolve("--code-value")],
        };
        probe.remove();
        return seen;
      });
      for (const [part, [actual, expected]] of Object.entries(seen)) assert.equal(actual, expected, part);
    });

    await check("an external change cannot hide a new entry inside a fold", async () => {
      await writeFile(join(o.vault, "other.bib"), "@misc{a,\n year=2023\n}\n");
      await o.run(() => sleep(500));
      await open("other.bib", { line: 0, focus: true });
      await o.run(() => cm().dom.querySelector(".cm-foldGutter .cm-gutterElement span[title]").click());
      const lines = () => o.run(() => cm().contentDOM.querySelectorAll(".cm-line").length);
      assert.equal(await lines(), 2);
      await writeFile(join(o.vault, "other.bib"), "@misc{a,\n year=2024\n}\n@misc{b,\n year=2025\n}\n");
      await o.run(() => sleep(1000));
      const visible = await o.run(() => [...cm().contentDOM.querySelectorAll(".cm-line")].map((line) => line.textContent));
      for (const line of ["@misc{b,", " year=2025"]) assert.ok(visible.includes(line), `${line} is hidden`);
    });

    await check("a file over 1 MB opens and takes typed text without long pauses", async () => {
      const entry = (i) => BIB.replace("knuth1984", `key${i}`).replace("}\n", `},\n  abstract = {${"Some words. ".repeat(20)}}\n`);
      const text = Array.from({ length: 4000 }, (_, i) => entry(i)).join("\n");
      assert.ok(text.length > 1_000_000);
      await writeFile(join(o.vault, "big.bib"), text);
      await o.run(async () => {
        while (!file("big.bib")) await sleep(50);
      });
      const times = await o.run(async () => {
        const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
        const measure = async (action) => {
          const start = performance.now();
          await action();
          await frame();
          return Math.round(performance.now() - start);
        };
        const result = { open: await measure(() => app.workspace.getLeaf(false).openFile(file("big.bib"), { active: true })) };
        const end = cm().state.doc.length;
        result.jump = await measure(() => cm().dispatch({ selection: { anchor: end }, scrollIntoView: true }));
        const typing = [];
        for (let i = 0; i < 20; i++) {
          typing.push(await measure(() => cm().dispatch({ changes: { from: 10, insert: "x" }, userEvent: "input.type" })));
        }
        result.type = Math.max(...typing);
        result.entries = await measure(() => app.workspace.activeLeaf.view.getEntries());
        result.save = await measure(() => app.workspace.activeLeaf.view.save());
        return result;
      });
      console.log(`      ${JSON.stringify(times)} ms for ${(text.length / 1e6).toFixed(1)} MB`);
      assert.ok(times.open < 1500 && times.jump < 500 && times.type < 100 && times.entries < 500, JSON.stringify(times));
    });

    await check("replace all writes a LaTeX command literally", async () => {
      await writeFile(join(o.vault, "other.bib"), "title={foo foo}\n");
      await o.run(() => sleep(500));
      await open("other.bib", { line: 0, focus: true });
      await o.press("f", "KeyF", 70, META);
      await o.insertText("foo");
      await o.press("Tab", "Tab", 9);
      const matches = await o.run(() => {
        const field = cm().dom.querySelector(".cm-search [name=replace]");
        field.focus();
        return cm().dom.querySelectorAll(".cm-searchMatch").length;
      });
      await o.insertText("\\textit{Bar}");
      await o.run(async () => {
        cm().dom.querySelector(".cm-search [name=replace]").dispatchEvent(new Event("change"));
        cm().dom.querySelector(".cm-search [name=replaceAll]").click();
        await app.workspace.activeLeaf.view.save();
      });
      assert.equal(matches, 2);
      assert.equal(await disk("other.bib"), "title={\\textit{Bar} \\textit{Bar}}\n");
    });

    const cursorLine = () => o.run(() => cm().state.doc.lineAt(cm().state.selection.main.head).number);

    await check("a link with a key goes to the entry, also when the file is not open yet", async () => {
      await o.run(async () => {
        await app.workspace.getLeaf(false).openFile(file("link.md"));
        await app.workspace.openLinkText("entries.bib#knuth:84", "link.md");
        await sleep(300);
      });
      assert.equal(await cursorLine(), 4);
    });

    await check("go to entry finds by title and moves the cursor", async () => {
      await open("entries.bib", { line: 0, focus: true });
      await o.run(() => app.commands.executeCommandById("bib-opener:go-to-entry"));
      await o.insertText("texbook");
      await o.run(() => sleep(300));
      if (process.env.E2E_SHOTS) await o.screenshot(join(process.env.E2E_SHOTS, "modal.png"));
      await o.press("Enter", "Enter", 13, 0, "\r");
      await o.run(() => sleep(300));
      assert.equal(await cursorLine(), 4);
      assert.equal(await o.run(() => cm().hasFocus), true);
    });

    await check("copy citation offers pandoc syntax", async () => {
      // Keeps the text away from the real clipboard.
      const copied = await o.run(async () => {
        let text = "";
        navigator.clipboard.writeText = async (t) => void (text = t);
        app.commands.executeCommandById("bib-opener:copy-citation");
        await sleep(100);
        return text;
      });
      assert.equal(copied, "[@knuth:84]");
    });

    await check("the settings window changes an open file at once, and the choice is saved", async () => {
      await open("refs.bib", { focus: true });
      const seen = await o.run(async () => {
        const look = () => ({
          numbers: cm().dom.querySelector(".cm-lineNumbers") !== null,
          wrapping: cm().contentDOM.classList.contains("cm-lineWrapping"),
        });
        const switchBoth = async () => {
          app.setting.open(); // Opening a file closes the window
          app.setting.openTabById("bib-opener");
          await sleep(300);
          const toggles = app.setting.activeTab.containerEl.querySelectorAll(".checkbox-container");
          for (const toggle of toggles) toggle.click();
          await sleep(300);
          app.setting.close();
          return toggles.length;
        };
        const before = look();
        const count = await switchBoth();
        const after = look();
        await app.plugins.disablePlugin("bib-opener");
        await app.plugins.enablePlugin("bib-opener");
        await app.workspace.getLeaf(false).openFile(file("refs.bib"), { active: true });
        await sleep(300);
        const reloaded = look();
        await switchBoth();
        return { count, before, after, reloaded, restored: look() };
      });
      const on = { numbers: true, wrapping: true };
      const off = { numbers: false, wrapping: false };
      assert.deepEqual(seen, { count: 2, before: on, after: off, reloaded: off, restored: on });
    });

    await check("line numbers stay readable when long lines scroll sideways", async () => {
      await open("refs.bib", { focus: true });
      const [actual, expected] = await o.run(() => {
        const probe = document.body.createDiv();
        probe.style.color = "var(--background-primary)";
        const colours = [getComputedStyle(cm().dom.querySelector(".cm-gutters")).backgroundColor, getComputedStyle(probe).color];
        probe.remove();
        return colours;
      });
      assert.equal(actual, expected);
    });

    await check("turning off line wrapping keeps the cursor in view", async () => {
      await open("long.bib", { focus: true });
      const seen = await o.run(async () => {
        const view = cm();
        view.dispatch({ selection: { anchor: 900 }, scrollIntoView: true });
        await sleep(300); // Until the scrolling is done
        const wrap = async (lineWrapping) => {
          await app.plugins.plugins["bib-opener"].changeSettings({ lineWrapping, lineNumbers: true });
          await sleep(300);
        };
        view.contentDOM.blur(); // As in the settings window. With focus, the browser scrolls by itself.
        await wrap(false);
        view.focus();
        await sleep(200);
        const caret = view.coordsAtPos(900);
        const box = view.scrollDOM.getBoundingClientRect();
        const wide = view.scrollDOM.scrollWidth > view.scrollDOM.clientWidth;
        await wrap(true);
        return { wide, inside: !!caret && caret.left >= box.left && caret.left <= box.right };
      });
      assert.deepEqual(seen, { wide: true, inside: true });
    });

    await check("the reading position stays when a setting changes, and a file opens at its start", async () => {
      await open("long.bib", { focus: true });
      const seen = await o.run(async () => {
        const plugin = app.plugins.plugins["bib-opener"];
        const view = cm();
        view.dom.style.height = "60px"; // So that the wrapped line is higher than the window
        view.dispatch({ selection: { anchor: 25 } });
        await sleep(200);
        view.scrollDOM.scrollTop = 80;
        await sleep(200);
        const before = view.scrollDOM.scrollTop;
        await plugin.changeSettings({ lineWrapping: true, lineNumbers: false });
        await sleep(300);
        const after = view.scrollDOM.scrollTop;
        view.dom.style.height = "";
        await plugin.changeSettings({ lineWrapping: false, lineNumbers: true });
        view.scrollDOM.scrollLeft = 900;
        await sleep(200);
        const sideways = view.scrollDOM.scrollLeft;
        app.workspace.activeLeaf.view.setViewData(view.state.doc.toString().replace("{k,", "{b,"), true);
        await sleep(300);
        const opened = view.scrollDOM.scrollLeft;
        app.workspace.activeLeaf.view.setViewData(view.state.doc.toString().replace("{b,", "{k,"), true);
        await plugin.changeSettings({ lineWrapping: true, lineNumbers: true });
        return { scrolled: before > 0, kept: Math.abs(after - before) < 5, sideways: sideways > 0, opened };
      });
      assert.deepEqual(seen, { scrolled: true, kept: true, sideways: true, opened: 0 });
    });

    await check("settings do not scroll sideways to a cursor that was out of sight", async () => {
      await open("long.bib", { focus: true });
      const seen = await o.run(async () => {
        const plugin = app.plugins.plugins["bib-opener"];
        const view = cm();
        const set = async (lineWrapping, lineNumbers) => {
          await plugin.changeSettings({ lineWrapping, lineNumbers });
          await sleep(300);
        };
        await set(false, true);
        view.dispatch({ selection: { anchor: 25 } });
        await sleep(200);
        view.scrollDOM.scrollLeft = 900;
        await sleep(200);
        await set(false, false);
        const sideways = view.scrollDOM.scrollLeft;
        await set(true, true);
        return sideways;
      });
      assert.equal(seen, 900);
    });

    await check("the commands are not offered in a note", async () => {
      const offered = await o.run(async () => {
        await app.workspace.getLeaf(false).openFile(file("note.md"), { active: true });
        return app.commands.commands["bib-opener:go-to-entry"].checkCallback(true);
      });
      assert.equal(offered, false);
    });

    await check("caret, selection and panels follow the dark theme", async () => {
      await o.run(async () => {
        app.changeTheme("obsidian");
        await sleep(300);
      });
      await open("refs.bib", { focus: true });
      await o.press("a", "KeyA", 65, META);
      await o.press("f", "KeyF", 70, META);
      await o.run(() => sleep(200));
      if (process.env.E2E_SHOTS) await o.screenshot(join(process.env.E2E_SHOTS, "dark.png"));
      const seen = await o.run(() => {
        const probe = document.body.createDiv();
        const resolve = (name) => {
          probe.style.color = `var(${name})`;
          return getComputedStyle(probe).color;
        };
        const style = (selector) => getComputedStyle(cm().dom.querySelector(selector));
        const seen = {
          caret: [style(".cm-cursor").borderLeftColor, resolve("--caret-color")],
          selection: [style(".cm-selectionBackground").backgroundColor, resolve("--text-selection")],
          panel: [style(".cm-panels").backgroundColor, resolve("--background-secondary")],
          button: [style(".cm-button").color, resolve("--text-normal")],
          field: [style(".cm-textfield").color, resolve("--text-normal")],
        };
        probe.remove();
        return seen;
      });
      for (const [part, [actual, expected]] of Object.entries(seen)) assert.equal(actual, expected, part);
    });
  } finally {
    await o.stop();
  }
}

async function clashCase() {
  const claim = `const o = require("obsidian");
    class V extends o.TextFileView { getViewType() { return "claim"; } getViewData() { return this.data; } setViewData() {} clear() {} }
    module.exports = class extends o.Plugin { onload() { this.registerView("claim", (l) => new V(l)); this.registerExtensions(["bib"], "claim"); } };`;
  const o = await startObsidian({ files: { "refs.bib": BIB }, extraPlugins: { claim } });
  try {
    await check("a clash with another plugin shows a notice, and the way out works", async () => {
      const seen = await o.run(async () => {
        await app.plugins.enablePlugin("claim");
        await app.plugins.enablePlugin("bib-opener");
        const notice = document.querySelector(".notice")?.textContent ?? "";
        const loaded = !!app.plugins.plugins["bib-opener"];
        await app.plugins.disablePlugin("claim");
        await app.plugins.disablePlugin("bib-opener");
        await app.plugins.enablePlugin("bib-opener");
        return { notice, loaded, owner: app.viewRegistry.typeByExtension.bib };
      });
      assert.match(seen.notice, /another plugin already opens \.bib files/);
      assert.equal(seen.loaded, true);
      assert.equal(seen.owner, "bib-opener");
    });
  } finally {
    await o.stop();
  }
}

for (const result of await Promise.allSettled([mainCases(), clashCase()])) {
  if (result.status === "rejected") {
    failed++;
    console.log(`FAIL  ${result.reason.stack}`);
  }
}
process.exit(failed ? 1 : 0);
