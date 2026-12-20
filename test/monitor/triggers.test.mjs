import { test } from "node:test";
import assert from "node:assert/strict";
import { vitalFlags, motionFlags, VITAL_LIMITS, MOTION_LIMITS } from "../../public/monitor/triggers.js";
import { createMonitor } from "../../public/monitor/core.js";
import { MemoryStore } from "../../public/monitor/store.js";
import { verifyChain } from "../../public/monitor/chain.js";

const codes = (flags) => flags.map((f) => f.code);

// The shape sensors.js returns. A value this browser does not expose arrives
// as a string, exactly as the reader reports it.
const vitals = (over = {}) => ({
  visibility: "visible",
  online: true,
  connection: { effectiveType: "wifi", downlinkMbps: 10, saveData: false },
  cores: 8,
  memoryGiB: 4,
  battery: { level: 0.8, charging: false },
  storage: { usedMB: 10, quotaGB: 2 },
  screen: { width: 1080, height: 2400, pixelRatio: 2.75, orientation: "portrait-primary" },
  ...over,
});

const motion = (over = {}) => ({ samples: 40, meanMs2: 9.8, sdMs2: 0.1, windowS: 2, ...over });

test("no flags when there is no earlier reading to compare with", () => {
  assert.deepEqual(vitalFlags(null, vitals()), []);
  assert.deepEqual(vitalFlags(vitals(), null), []);
  assert.deepEqual(motionFlags(null, motion()), []);
  assert.deepEqual(motionFlags(motion(), null), []);
});

test("no flags when nothing changed", () => {
  assert.deepEqual(vitalFlags(vitals(), vitals()), []);
  assert.deepEqual(motionFlags(motion(), motion()), []);
});

test("a battery drop of the stated size is flagged, a smaller one is not", () => {
  const dropped = vitalFlags(vitals(), vitals({ battery: { level: 0.78, charging: false } }));
  assert.deepEqual(codes(dropped), ["BATTERY_DROP"]);
  assert.match(dropped[0].text, /80% to 78%/);
  assert.equal(VITAL_LIMITS.batteryDropPct, 2);
  assert.deepEqual(vitalFlags(vitals(), vitals({ battery: { level: 0.79, charging: false } })), []);
});

test("a charging state change is flagged in both directions", () => {
  assert.deepEqual(codes(vitalFlags(vitals(), vitals({ battery: { level: 0.8, charging: true } }))), ["CHARGING_CHANGED"]);
  assert.deepEqual(codes(vitalFlags(vitals({ battery: { level: 0.8, charging: true } }), vitals())), ["CHARGING_CHANGED"]);
});

test("a lost or restored connection and a change of connection type are flagged", () => {
  assert.deepEqual(codes(vitalFlags(vitals(), vitals({ online: false }))), ["CONNECTION_LOST"]);
  assert.deepEqual(codes(vitalFlags(vitals({ online: false }), vitals())), ["CONNECTION_RESTORED"]);
  assert.deepEqual(
    codes(vitalFlags(vitals(), vitals({ connection: { effectiveType: "cellular", downlinkMbps: 2, saveData: false } }))),
    ["NETWORK_CHANGED"],
  );
});

test("page visibility, screen rotation and storage growth are flagged", () => {
  assert.deepEqual(codes(vitalFlags(vitals(), vitals({ visibility: "hidden" }))), ["VISIBILITY_CHANGED"]);
  assert.deepEqual(
    codes(vitalFlags(vitals(), vitals({ screen: { width: 2400, height: 1080, pixelRatio: 2.75, orientation: "landscape-primary" } }))),
    ["SCREEN_ROTATED"],
  );
  const grew = vitalFlags(vitals(), vitals({ storage: { usedMB: 60, quotaGB: 2 } }));
  assert.deepEqual(codes(grew), ["STORAGE_GREW"]);
  assert.equal(VITAL_LIMITS.storageStepMB, 50);
  assert.deepEqual(vitalFlags(vitals(), vitals({ storage: { usedMB: 59, quotaGB: 2 } })), []);
});

test("values the browser did not expose are never compared", () => {
  const bare = vitals({
    battery: "not exposed by this browser",
    connection: "not exposed by this browser",
    storage: "not exposed by this browser",
    online: undefined,
    visibility: undefined,
  });
  const cur = vitals({
    battery: { level: 0.5, charging: true },
    connection: { effectiveType: "cellular" },
    storage: { usedMB: 500, quotaGB: 2 },
    online: false,
    visibility: "hidden",
  });
  assert.deepEqual(vitalFlags(bare, cur), []);
});

test("a motion mean change and a rise in spread are flagged with the stated thresholds", () => {
  const changed = motionFlags(motion(), motion({ meanMs2: 11.5 }));
  assert.deepEqual(codes(changed), ["MOTION_CHANGED"]);
  assert.equal(MOTION_LIMITS.meanStepMs2, 1.5);
  assert.deepEqual(motionFlags(motion(), motion({ meanMs2: 11.2 })), []);
  const spike = motionFlags(motion(), motion({ sdMs2: 4.2 }));
  assert.deepEqual(codes(spike), ["MOTION_SPIKE"]);
  assert.deepEqual(motionFlags(motion({ sdMs2: 5 }), motion({ sdMs2: 6 })), [], "a spread already flagged is not flagged again");
});

// A fake browser: the vitals and motion readers are driven from a list of
// readings, so a change can be staged between two samples.
function harness({ store = new MemoryStore(), vitals: vitalsReadings = [vitals()], motion: motionReadings = [motion()] } = {}) {
  const i = { vitals: 0, motion: 0 };
  const collectors = {
    clock: { async read() { return { ok: true, metrics: { wallMs: 1, monoMs: 1 } }; } },
    timing: { async read() { return { ok: true, metrics: { expectedMs: 200, observedMs: 200, lateMs: 0 } }; } },
    vitals: {
      async read() {
        return { ok: true, metrics: vitalsReadings[Math.min(i.vitals++, vitalsReadings.length - 1)] };
      },
    },
    motion: {
      start() {},
      stop() {},
      async read() {
        return { ok: true, metrics: motionReadings[Math.min(i.motion++, motionReadings.length - 1)] };
      },
    },
    signals: { async read() { return { ok: false, reason: "only available in the Android app" }; }, start() {}, stop() {} },
  };
  const monitor = createMonitor({ store, collectors, now: () => 1_000_000, intervalMs: 30000 });
  return { monitor, store };
}

test("a battery drop is stored as a flag inside the chained observation record", async () => {
  const { monitor, store } = harness({ vitals: [vitals(), vitals({ battery: { level: 0.76, charging: false } })] });
  await monitor.init();
  await monitor.setGrant("vitals", true);
  const first = await monitor.sample();
  assert.deepEqual(first.flags, [], "the first reading after switching on has no baseline");
  const second = await monitor.sample();
  assert.deepEqual(codes(second.flags), ["BATTERY_DROP"]);
  const rec = (await store.all()).at(-1);
  assert.equal(rec.type, "OBSERVATION");
  assert.deepEqual(codes(rec.payload.flags), ["BATTERY_DROP"]);
  assert.match(rec.summary, /1 unexplained change/);
  const v = await verifyChain(await store.all());
  assert.equal(v.ok, true);
  assert.equal(v.headHash, rec.hash, "the flagged record is the head the chain is verified against");
});

test("a flag cannot be edited out of a stored record without breaking the chain", async () => {
  const { monitor, store } = harness({ vitals: [vitals(), vitals({ battery: { level: 0.76, charging: false } })] });
  await monitor.init();
  await monitor.setGrant("vitals", true);
  await monitor.sample();
  await monitor.sample();
  const records = await store.all();
  const edited = structuredClone(records);
  edited.at(-1).payload.flags[0].code = "NOTHING_TO_SEE";
  const v = await verifyChain(edited);
  assert.equal(v.ok, false);
  assert.equal(v.reason, "payload was changed after it was written");
  assert.equal((await verifyChain(records)).ok, true);
});

test("the vitals baseline is rebuilt from the chain, so a new session still flags the change", async () => {
  const store = new MemoryStore();
  const a = harness({ store, vitals: [vitals()] });
  await a.monitor.init();
  await a.monitor.setGrant("vitals", true);
  await a.monitor.sample();
  const b = harness({ store, vitals: [vitals({ battery: { level: 0.5, charging: false } })] });
  await b.monitor.init();
  const r = await b.monitor.sample();
  assert.deepEqual(codes(r.flags), ["BATTERY_DROP"]);
  assert.equal((await verifyChain(await store.all())).ok, true);
});

test("a motion change is stored the same way, next to its measurements", async () => {
  const { monitor, store } = harness({ motion: [motion(), motion({ meanMs2: 12.4, sdMs2: 4.6 })] });
  await monitor.init();
  await monitor.setGrant("motion", true);
  await monitor.sample();
  const r = await monitor.sample();
  assert.deepEqual(codes(r.flags).sort(), ["MOTION_CHANGED", "MOTION_SPIKE"]);
  const rec = (await store.all()).at(-1);
  assert.equal(rec.payload.readings.motion.meanMs2, 12.4);
  assert.deepEqual(codes(rec.payload.flags).sort(), ["MOTION_CHANGED", "MOTION_SPIKE"]);
  assert.equal((await verifyChain(await store.all())).ok, true);
});

test("flags from two different sensor groups land in one record", async () => {
  const { monitor, store } = harness({
    vitals: [vitals(), vitals({ online: false })],
    motion: [motion(), motion({ meanMs2: 12.0 })],
  });
  await monitor.init();
  await monitor.setGrant("vitals", true);
  await monitor.setGrant("motion", true);
  await monitor.sample();
  const r = await monitor.sample();
  assert.deepEqual(codes(r.flags).sort(), ["CONNECTION_LOST", "MOTION_CHANGED"]);
  const rec = (await store.all()).at(-1);
  assert.deepEqual(codes(rec.payload.flags).sort(), ["CONNECTION_LOST", "MOTION_CHANGED"]);
  assert.equal(rec.payload.readings.vitals.online, false);
  assert.equal((await verifyChain(await store.all())).ok, true);
});

test("a browser that exposes nothing still records the reading, with no flag invented for it", async () => {
  const bare = vitals({
    battery: "not exposed by this browser",
    connection: "not exposed by this browser",
    storage: "not exposed by this browser",
  });
  const { monitor, store } = harness({ vitals: [bare, bare] });
  await monitor.init();
  await monitor.setGrant("vitals", true);
  await monitor.sample();
  const r = await monitor.sample();
  assert.deepEqual(r.flags, []);
  assert.equal((await verifyChain(await store.all())).ok, true);
});
