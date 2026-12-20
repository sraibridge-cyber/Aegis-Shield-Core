// Change flags for the two browser-side groups: device status (vitals) and
// motion. Pure logic: the same rule as signals.js. The thresholds are stated
// here and in docs/MONITOR.md.

export const VITAL_LIMITS = { batteryDropPct: 2, storageStepMB: 50 };
export const MOTION_LIMITS = { meanStepMs2: 1.5, spreadMs2: 4 };

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const obj = (v) => (v && typeof v === "object" ? v : null);

export function vitalFlags(prev, cur) {
  if (!prev || !cur) return [];
  const flags = [];

  const pb = obj(prev.battery);
  const cb = obj(cur.battery);
  if (pb && cb) {
    const pl = num(pb.level);
    const cl = num(cb.level);
    if (pl !== null && cl !== null && Math.round((pl - cl) * 100) >= VITAL_LIMITS.batteryDropPct) {
      flags.push({ code: "BATTERY_DROP", text: `Battery fell from ${Math.round(pl * 100)}% to ${Math.round(cl * 100)}% since the last reading.` });
    }
    if (typeof pb.charging === "boolean" && typeof cb.charging === "boolean" && pb.charging !== cb.charging) {
      flags.push({ code: "CHARGING_CHANGED", text: `Charging state changed since the last reading: ${pb.charging ? "charging" : "on battery"} → ${cb.charging ? "charging" : "on battery"}.` });
    }
  }

  if (typeof prev.online === "boolean" && typeof cur.online === "boolean" && prev.online !== cur.online) {
    flags.push({ code: cur.online ? "CONNECTION_RESTORED" : "CONNECTION_LOST", text: cur.online ? "The browser reported a network connection again since the last reading." : "The browser reported no network connection since the last reading." });
  }

  const pe = obj(prev.connection) ? prev.connection.effectiveType : null;
  const ce = obj(cur.connection) ? cur.connection.effectiveType : null;
  if (typeof pe === "string" && typeof ce === "string" && pe !== ce) {
    flags.push({ code: "NETWORK_CHANGED", text: `The connection type changed since the last reading: ${pe} → ${ce}.` });
  }

  if (typeof prev.visibility === "string" && typeof cur.visibility === "string" && prev.visibility !== cur.visibility) {
    flags.push({ code: "VISIBILITY_CHANGED", text: `Page visibility changed since the last reading: ${prev.visibility} → ${cur.visibility}.` });
  }

  const po = obj(prev.screen) ? prev.screen.orientation : null;
  const co = obj(cur.screen) ? cur.screen.orientation : null;
  if (typeof po === "string" && typeof co === "string" && po !== co) {
    flags.push({ code: "SCREEN_ROTATED", text: `Screen orientation changed since the last reading: ${po} → ${co}.` });
  }

  const ps = obj(prev.storage) ? num(prev.storage.usedMB) : null;
  const cs = obj(cur.storage) ? num(cur.storage.usedMB) : null;
  if (ps !== null && cs !== null && cs - ps >= VITAL_LIMITS.storageStepMB) {
    flags.push({ code: "STORAGE_GREW", text: `Storage used by this site grew by ${Math.round(cs - ps)} MB since the last reading (${ps} → ${cs} MB).` });
  }

  return flags;
}

export function motionFlags(prev, cur) {
  if (!prev || !cur) return [];
  const flags = [];

  const pm = num(prev.meanMs2);
  const cm = num(cur.meanMs2);
  if (pm !== null && cm !== null && Math.abs(cm - pm) >= MOTION_LIMITS.meanStepMs2) {
    flags.push({ code: "MOTION_CHANGED", text: `Mean acceleration changed from ${pm} to ${cm} m/s² since the last reading.` });
  }

  const psd = num(prev.sdMs2);
  const csd = num(cur.sdMs2);
  if (csd !== null && csd >= MOTION_LIMITS.spreadMs2 && (psd === null || !(psd >= MOTION_LIMITS.spreadMs2))) {
    flags.push({ code: "MOTION_SPIKE", text: `Motion spread over the 2 s window was ${csd} m/s², at or above the ${MOTION_LIMITS.spreadMs2} m/s² threshold.` });
  }

  return flags;
}