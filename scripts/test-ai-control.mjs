// Run with Node 22+ and a built Tasteful Browser executable.
// node scripts/test-ai-control.mjs /path/to/tasteful-browser
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const executable = process.argv[2];
assert(executable, "Pass the path to a built Tasteful Browser executable");

async function launch(t, yolo) {
  const home = await mkdtemp(join(tmpdir(), "tasteful-ai-"));
  const prefs = {
    "browser.aboutwelcome.enabled": false,
    "browser.shell.checkDefaultBrowser": false,
    "browser.startup.homepage_override.mstone": "ignore",
    "tasteful.ai.enabled": true,
    "tasteful.ai.yolo": yolo,
    "remote.experimental.dynamicstart.enabled": true,
    "remote.experimental.dynamicstart.autostart": false,
    "remote.experimental.dynamicstart.prompt.enabled": true,
    "remote.experimental.dynamicstart.banner.enabled": true,
    "remote.experimental.dynamicstart.connectionbanner.enabled": true,
    "remote.experimental.dynamicstart.port": 0,
    "marionette.port": 0,
  };
  await writeFile(
    join(home, "user.js"),
    Object.entries(prefs)
      .map(([name, value]) => `user_pref("${name}", ${JSON.stringify(value)});`)
      .join("\n")
  );
  const args = ["--headless", "-no-remote", "-profile", home, "-purgecaches"];
  if (!yolo) {
    args.push("--remote-debugging-port", "0");
  }
  const child = spawn(resolve(executable), [...args, "about:blank"], {
    env: { ...process.env, HOME: home },
    stdio: ["ignore", "ignore", "inherit"],
  });
  t.after(async () => {
    if (child.pid && child.exitCode === null && !child.signalCode) {
      const exit = once(child, "exit");
      child.kill();
      const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
      await exit;
      clearTimeout(timer);
    }
    await rm(home, { recursive: true, force: true });
  });
  await once(child, "spawn");
  for (let i = 0; i < 200; i++) {
    assert.equal(child.exitCode, null, "Browser exited during startup");
    try {
      const { ws_port } = JSON.parse(
        await readFile(join(home, "WebDriverBiDiServer.json"))
      );
      const port = yolo
        ? Number(await readFile(join(home, "MarionetteActivePort")))
        : null;
      if (ws_port && (!yolo || port)) {
        return { url: `ws://127.0.0.1:${ws_port}/session`, port };
      }
    } catch (e) {
      if (e.code !== "ENOENT" && !(e instanceof SyntaxError)) {
        throw e;
      }
    }
    await delay(100);
  }
  assert.fail("Browser did not start the requested listeners");
}

// These clients send one command at a time on each independent transport.
async function bidi(url) {
  const socket = new WebSocket(url);
  await once(socket, "open");
  let id = 0;
  return {
    close: () => socket.close(),
    async send(method, params = {}) {
      const response = once(socket, "message");
      socket.send(JSON.stringify({ id: ++id, method, params }));
      const packet = JSON.parse((await response)[0].data);
      assert.equal(packet.id, id);
      assert.equal(packet.type, "success", packet.message);
      return packet.result;
    },
  };
}

async function marionette(port) {
  const socket = connect(port, "127.0.0.1");
  let id = 0;
  async function read() {
    let bytes = Buffer.alloc(0);
    for (;;) {
      const [chunk] = await once(socket, "data");
      bytes = Buffer.concat([bytes, chunk]);
      const colon = bytes.indexOf(58);
      if (
        colon > 0 &&
        bytes.length === colon + 1 + Number(bytes.subarray(0, colon))
      ) {
        return JSON.parse(bytes.subarray(colon + 1));
      }
    }
  }
  assert.equal((await read()).marionetteProtocol, 3);
  return {
    close: () => socket.destroy(),
    async send(method, params = {}) {
      const packet = JSON.stringify([0, ++id, method, params]);
      socket.write(`${Buffer.byteLength(packet)}:${packet}`);
      const [type, request, error, result] = await read();
      assert.equal(type, 1);
      assert.equal(request, id);
      assert.equal(error, null);
      return result;
    },
  };
}

test(
  "YOLO starts both listeners and supports concurrent local agents",
  { timeout: 35000 },
  async (t) => {
    const { url, port } = await launch(t, true);
    const [a, b, c, d] = await Promise.all([
      bidi(url),
      bidi(url),
      marionette(port),
      marionette(port),
    ]);
    const sessions = await Promise.all([
      a.send("session.new", { capabilities: {} }),
      b.send("session.new", { capabilities: {} }),
      c.send("WebDriver:NewSession", { webSocketUrl: true }),
      d.send("WebDriver:NewSession"),
    ]);
    assert.equal(new Set(sessions.map((s) => s.sessionId)).size, 4);
    assert.equal((await b.send("session.status")).ready, true);
    await assert.rejects(
      a.send("session.new", { capabilities: {} }),
      /already has a session/
    );

    const attached = await bidi(sessions[2].capabilities.webSocketUrl);
    await attached.send("browsingContext.getTree");
    attached.close();
    const late = await marionette(port);
    await late.send("WebDriver:NewSession");

    const { context } = await a.send("browsingContext.create", {
      type: "tab",
      background: true,
    });
    await a.send("browsingContext.navigate", {
      context,
      url: "data:text/html,<title>Shared</title><p>Agent test</p>",
      wait: "complete",
    });
    await a.send("session.end");
    const value = await b.send("script.evaluate", {
      target: { context },
      expression: "document.title",
      awaitPromise: true,
    });
    assert.equal(value.result.value, "Shared");

    // Two drivers can target the same document and retain their own actor state.
    await Promise.all(
      [c, d].map(async (client) => {
        await client.send("WebDriver:SwitchToWindow", {
          handle: context,
          focus: false,
        });
        assert.match(
          (await client.send("WebDriver:GetPageSource")).value,
          /Agent test/
        );
      })
    );
    await c.send("WebDriver:DeleteSession");
    b.close();
    late.close();
    assert.match((await d.send("WebDriver:GetPageSource")).value, /Agent test/);
    await d.send("WebDriver:DeleteSession");
    c.close();
    d.close();
  }
);

test(
  "command-line automation keeps its single-session behavior",
  { timeout: 30000 },
  async (t) => {
    const { url } = await launch(t, false);
    const a = await bidi(url);
    await a.send("session.new", { capabilities: {} });
    const b = await bidi(url);
    assert.equal((await b.send("session.status")).ready, false);
    await assert.rejects(
      b.send("session.new", { capabilities: {} }),
      /Maximum number/
    );
    await a.send("session.end");
    b.close();
  }
);
