import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const row = { ActivityId: 42, SessionId: 9, Start: "2030-02-03T07:00:00", RemainingSpots: 4 };
const rows = JSON.stringify([row]);
const activity = JSON.stringify({ ActivityId: 42, DisplayFacility: "Rink [A] }" });
const list = '_activityList = [{"ActivityId":42,"DisplayActivityRegistrationType":"Single Session"}];';

for (const [name, html, valid] of [
  ["V2", `window.activityV2Boot = {
    activity: ${activity},
    sessionList: [],
    registrationScheduleList: ${rows},
  };`, true],
  ["legacy", `window.ActivityItemManager._activity = ${activity};
    jQuery("#singleSessionSchedule").kendoScheduler({"data":{"Data":${rows}}});`, true],
  ["missing rows", `window.activityV2Boot = {
    activity: ${activity},
  };`, false],
]) {
  test(name, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "starcenter-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const out = join(dir, "schedule.json");
    const server = createServer((req, res) => res.end(req.url === "/list" ? list : html));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const url = "http://127.0.0.1:" + server.address().port;
    await run(process.execPath, [
      "scripts/scrape-starcenter-schedules.mjs", "--from-date=all", "--out=" + out,
      "--activity-list-url=" + url + "/list", "--activity-base-url=" + url + "/",
    ], { cwd: join(import.meta.dirname, "..") });

    const result = JSON.parse(await readFile(out, "utf8"));
    assert.equal(result.errors.length, valid ? 0 : 1);
    assert.equal(result.sessions.length, valid ? 1 : 0);
    if (valid) {
      assert.equal(result.sessions[0].slotsAvailable, 4);
      assert.equal(result.sessions[0].rinkLocation, "Rink [A] }");
      assert.equal(result.sessions[0].sessionId, 9);
    }
  });
}
