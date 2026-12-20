# AEGIS

AEGIS is a local, offline-capable browser application for recording observations and sealing them on the device that runs it. It has 15 routes, no server, no account, and no vendor key. The running app is the static bundle in `public/`; the `src/` directory is the Vincen template scaffold and is not part of the AEGIS runtime.

Built by Kyle S. Whitlock (Complex System Sanity Labs). Licence and copyright are in `LICENSE`.

## What this is

AEGIS is a static, local-first browser instrument for recording observations and sealing them on the device that runs it. It has 15 routes, no backend, no account, and no vendor key. The runtime is a prebuilt static bundle in `public/assets/`; the repository also contains the Vincen template scaffold in `src/`, which is not part of the AEGIS runtime.

The app writes a SHA-256 hash chain in IndexedDB, rolls the record hashes into a Merkle root, signs checkpoint roots with ECDSA P-256, and can encrypt the local ledger, baseline and settings with AES-GCM-256 under a PBKDF2-SHA256 key. It can export a JSON evidence pack, an `AFFIDAVIT.txt`, and standalone checkpoint receipts. A third party can load a pack or receipt in `/#/verify` and recompute the chain, the Merkle root, the signatures, the embedded key fingerprint and the anchor digest without the exporter's device.

The app's own `/free` page says "no telemetry" and "Nothing phones home". That statement is true of a clean build from this repository. It is not true of the vendor-hosted copy, which injects the beacons named under "Vendor-hosted copy vs a reproducible build" below.

## What it is not

- It does not detect surveillance.
- It does not block, jam, spoof, or transmit anything. It emits no counter-signal or other radio output of its own; the only radio activity is the browser's Bluetooth connection when the user explicitly selects a device.
- It does not prove that any person or device was observed.
- It does not establish admissibility in any legal proceeding.
- It is not a certification of security, compliance, or safety.
- It does not attest to the trustworthiness of the device, browser, operating system, or extensions it runs on. A passing self-test proves only that specific code paths returned specific values in that browser at that moment.
- It does not provide a recovery service. There is no account, no vendor key, and no server-side copy.
- It does not make the vendor-hosted copy beacon-free. The vendor-hosted copy injects the beacons listed below; a clean build from this repository does not.

## Reading the first screen

The first screen shows several status lines that look like warnings. Here is what each one means.

- **NEW INSTANCE ON THIS BROWSER.** The app found no identity stored for this browser. That is the normal result on the first visit, on a new device, or in a new browser. Nothing was replaced. Older releases labelled this case "INSTANCE IDENTITY CHANGED", which read as an alarm for no reason.
- **INSTANCE IDENTITY CHANGED.** The identity stored for this browser no longer matches the key it holds now. This is the one to take seriously. Common causes are cleared browser data, switching browsers, or restoring a backup. Records sealed before the change do not continue the new chain.
- **NO READING YET** and **NOT SET.** Nothing has been measured yet, and no vault passphrase is set. These are empty states, not failures. Set a passphrase in `/soul` to seal the vault.
- **FAIL in the session audit.** The audit counts real network calls and third-party origins it can see from the page. The vendor-hosted copy loads an analytics script and sends a beacon, so those rows fail there. A clean build from this repository does not add them. The FAIL lines report what the page can observe. They do not mean the app's own code is broken.

## Device monitor (`/monitor/`)

A separate page at `/monitor/` reads only the device readings you switch on (clock agreement, timer regularity, device status, motion), seals each reading into a SHA-256 hash chain on the device, and shows whether the chain verifies. It can export the log and check an exported file. It works with every switch off. It does not detect monitoring and cannot prove that nobody is monitoring the device. See `docs/MONITOR.md` for the permissions, the scoring layer, what the browser cannot reach, and how to verify a log.

## Android app: SIMM (System Information Metrics Monitor)

`android-monitor/` is a native Android app that runs the same monitor on the phone. It adds switch-controlled signals that Android exposes: accessibility services, notification access, device administrators, user-installed certificates, VPN and proxy settings, developer options, and whether another app is recording audio or using a camera (counts only, no app names).

The app is built on the CSS Labs Android SDK (`csslabs-sdk/`), a reusable library with the same hash-chained log, the device-signal readers, the consent layer and a scoring interface for the CC and SS framework. See `csslabs-sdk/README.md`.

It declares no internet permission. Its manifest permits only `ACCESS_NETWORK_STATE`, which lets it ask whether a VPN or proxy is set and does not allow sending anything. `scripts/check-android-privacy.sh` checks the built manifest, the bundled web files and the sources. It cannot prove that no one is monitoring the phone, and it cannot see which app is using the microphone or camera. See `docs/ANDROID.md` for what Android hides, how to install a build from the repository's workflow artifacts, and how to sign and publish a release.

## CSS Labs Android SDK

The on-device monitor logic now lives in a library module, `csslabs-sdk/` (version 0.1.0). SIMM is its sample app. The SDK keeps the same promise: its manifest declares only `ACCESS_NETWORK_STATE`, it has no network dependency, and it sends nothing off the phone. See `csslabs-sdk/README.md` for the API and a 10-line example.

## Routes

| Route | What it shows |
| --- | --- |
| `/` | Hull console: device and declared siblings, hull fingerprint, five-layer stack, session audit. |
| `/nerve` | Passive observation: browser-exposed sensors, session events, optional user-selected Bluetooth; detection only. |
| `/mind` | Resonance calculus: six-domain `μ`, domain contributions, anomaly score, adaptive baseline. |
| `/memory` | Merkle Bonsai ledger: records, checkpoints, receipts, tamper lab, export. |
| `/soul` | Vault and seal keys: Seal A, Seal B keeper, passphrase, rotation, local wipe. |
| `/verify` | Third-party verifier: load a pack or receipt and recompute chain, Merkle root, signatures, fingerprint, anchor. |
| `/clock` | The one flaw: clock caveat, clock watch, human anchor protocol, attestation form. |
| `/free` | Distribution and provenance: cost, distribution, install, honest limits. |
| `/install` | Install from the browser: Android/Chrome, iOS/Safari, desktop, offline proof. |
| `/wiring` | Doctrine: what is actually wired, dual seal, five layers, platform limits. |
| `/selftest` | Self-test console: 46 checks with measured values. |
| `/self-test` | Alias of `/selftest`; same component. |
| `/guide` | Plain-language field guide: one record from measurement to export. |
| `/instance` | Instance identity: hull id, reset boundary, key rotation, backup status. |
| `/recovery` | Recovery cases: keeper lost, browser data cleared, both lost. |

Routes are hash routes. `index.html` rewrites known pathnames to hashes, so `/#/nerve` and `/nerve` open the same page.

## Run it in a browser

Neither directory in this repository is serveable on its own, and no script in `package.json` assembles them. `package.json` declares exactly one build script, `vite build`, and no script in it copies `public/` into `dist/`, rewrites the root `index.html`, or removes the host beacons. The root `index.html` loads `./assets/index-CL6IUdNY.js`, and no `assets/` directory exists at the repository root — those files live under `public/assets/` — so a bare `vite build` has no `./assets/...` to resolve from the root. Whatever it emits, it is not the assembled AEGIS tree this project ships.

The browser build is assembled the way the CI build assembles it: one directory holding the root `index.html` beside the contents of `public/`. The root file is the shell that mounts the app; `public/` holds `assets/`, `icons/`, `manifest.json` and `service-worker.js`, and has no `index.html` of its own.

```bash
rm -rf www
mkdir -p www
cp index.html www/index.html
cp -R public/. www/
python3 -m http.server 8080 --directory www
```

Open `http://localhost:8080`. It must be served, not opened as a `file://` URL, because Web Crypto and the service worker require HTTPS or localhost.

The Android wrapper builds this same tree: the workflow stages it and hands it to Capacitor as the web directory.

## Install to a home screen

- **Chrome / Android:** open the served page and use the browser's install action. Chrome only offers the install prompt after the page has loaded successfully at least once.
- **iOS / Safari:** Share → Add to Home Screen.
- **Desktop:** use the install icon in the address bar where the browser exposes it.
- The app registers `service-worker.js` on load and caches the app shell. After the first successful load, the app can run with the network off. The first load itself needs the network.

## Run fully offline after one load

1. Serve the assembled `www/` directory over HTTPS or localhost.
2. Load the page once with the network on and wait for the service worker to activate. The self-test's "Service worker registration" check reports the active registration.
3. Switch the network off and reload. The service worker serves the cached shell.
4. The app's own code makes no outbound request. The browser may still make its own requests (favicon, DNS, update checks) outside the app's control.

## Build from source

There is no separate compile step for the AEGIS runtime. The runtime is the prebuilt bundle committed under `public/assets/`, and the root `index.html` loads it directly; the assembly in the section above is the whole of the local build.

The `src/` tree is the Vincen template scaffold (React 19 + Vite + TanStack Router + Neon) and is not part of the AEGIS runtime. The AEGIS app's editable source is not in this repository; the committed bundle is the only AEGIS implementation present. A local build therefore cannot differ from the committed bundle except by the host-beacon removal described below, and the file count of an assembled tree is whatever `public/` plus the root `index.html` hold at that commit. This README does not restate that as a fixed number, because it changes whenever the bundle does.

## Self-host

The assembled `www/` directory is static files. Any static host works: GitHub Pages (the recommended primary address), an object store, or any web server. There is no server-side component. For GitHub Pages, publish the contents of `www/` to a `gh-pages` branch or a `/docs` folder and enable Pages for that source. Neither the repository root nor `public/` is deployable on its own: the root `index.html` cannot resolve `./assets/...` there, and `public/` has no `index.html`.

## Vendor-hosted copy vs a reproducible build

The vendor-hosted copy is the same static bundle plus host-injected telemetry:

- an inline `navigator.sendBeacon('/__va', ...)` script in `index.html`, firing on `visibilitychange` and `pagehide`;
- `__vincen__/collector.js`, which beacons page loads, SPA route changes, JS errors, and failed backend requests to `/__vincen__/log`;
- the vendor host may also inject `window.__VINCEN__` at publish time outside this repository.

A clean build from this repository removes the first two. The third is outside the repository and cannot be removed here. The app's own `/free` page says "no telemetry" and "Nothing phones home"; that statement is true of a clean build from this repository, not of the vendor-hosted copy. The AEGIS bundle in `public/assets/` is unchanged; the difference is the host injection.

## Known divergences from the framework

The shipped MIND scorer computes a weighted arithmetic mean, not the framework's weighted geometric mean. τ is not empirically calibrated from a reference battery. There is no external timestamp authority or third-party anchor, so dates rest on the device clock; the human anchor procedure on `/clock` mitigates this but does not solve it. The app does not compute the framework's `sanity = (μ ≥ τ) ∧ R(S) ∧ G(S)` predicate; it computes `μ` and a separate `anomaly` score with an `ALLOW/WATCH/QUARANTINE` decision. The six domains are redefined as instrument domains. See `docs/FRAMEWORK.md` for the full table.

## Licence

MIT. Copyright (c) 2026 Complex System Sanity Labs / Kyle S. Whitlock. See `LICENSE`.

## Closing limitations

AEGIS records observations and seals them on the device that runs it. It does not detect surveillance, block or jam anything, or transmit anything. A verification pass proves only that the records have not changed since sealing on that device; it does not prove the observations were true, when they happened, or that the device was uncompromised. The device clock is not an external timestamp authority. A clean build from this repository contains no host beacons; the vendor-hosted copy does, and the app's own "no telemetry" statement is true only of the clean build. If you need a copy you can inspect, build it from this repository and compare the files.

## Native Android wrapper

The `native/` directory is an additive Capacitor 6 wrapper for the web build. The browser build is the prototype; the APK is the distributable artifact, because it wraps the same web bundle and adds native capabilities the browser sandbox cannot expose. The APK is not local configuration and is not experimental: it is built by `.github/workflows/build-apk.yml` on every push to `main`. That workflow generates the Android project with `npx cap add android` — no `android/` directory is committed to this repository — overlays this repository's `native/plugins`, replaces the app manifest, runs the Gradle build, and fails unless the compiled plugin classes are present in the packaged `classes*.dex`. It installs the exact `@capacitor` versions that `native/package.json` pins into an isolated build directory and fails the build unless the installed version of every declared package equals its pinned version, so the wrapper this repository declares and the wrapper CI builds cannot drift apart without failing the build. See `native/README.md` for the local build commands, the provider matrix, and the limits.

## Download and check the APK

Each app build is published as a GitHub release carrying two assets: `app-debug.apk` and `app-debug.apk.sha256`. `apk-latest` is a moving tag: its two assets are replaced in place on every build, and each build is also stored under its own tag, `apk-YYYYMMDDTHHMMSSZ`, which is never overwritten, so moving the pointer never withdraws a build. Every archived build is published as a pre-release, and `apk-latest` is the only full release, which is why it alone carries GitHub's Latest marker. The single pre-gate binary has no timestamped tag: it is preserved under `apk-prev-15e0567a74b0`, which is likewise a pre-release and carries the same two assets. What has been removed from this repository is a duplicate copy of a binary another tag already held, and one release created with no assets at all; no distinct archived build has been withdrawn.

To check a download against the release record, from a clone of this repository:

```bash
bash scripts/verify-release.sh                       # apk-latest
bash scripts/verify-release.sh apk-20261026T131213Z  # one archived build
```

The script reads both asset URLs out of the public release metadata, downloads them, and compares the digest the sidecar records against the digest of the bytes it downloaded. It reports whether `sha256sum -c app-debug.apk.sha256` applies to that release: builds published after the sidecar-format fix carry one bare digest line that `sha256sum -c` reads directly, while earlier builds carry a legacy two-line form that `sha256sum -c` rejects outright — for those the script compares the recorded digest and byte count against the binary itself and states plainly that the one-command check does not apply. The asset reads are public: no account, token or credential is needed.

A pass establishes that the bytes you downloaded are the bytes the release records. It does not establish who produced them, that any commit in this repository reproduces them (the build is not bit-reproducible), or that the code is safe to run. The APK carries a debug signature, which identifies no publisher. The device clock is still not an external timestamp authority, and a release date is not evidence of when a binary was built.

## Native capability bridge (SEGMENT 3)

The APK path now includes a native `HullTelemetry` plugin. It is read-only, consent-gated, and returns an explicit failure code instead of a placeholder value. The Java is written but **not compiled in this repository's development environment**; the Capacitor/Gradle CI path is what compiles it. The published website is a separate build; this repository's `public/` bundle is the source of truth for the APK and may diverge from the published site.

| Capability | What is read | Android API | Permission | Default |
| --- | --- | --- | --- | --- |
| VITALS | Battery level/status/temperature/voltage/current, thermal status, memory, storage, uptime, CPU load, app PSS/threads | `BatteryManager`, `PowerManager`, `ActivityManager.MemoryInfo`, `StatFs`, `SystemClock`, `Runtime`, `Debug.MemoryInfo` | none | on |
| MOTION | Accelerometer, gyroscope, magnetometer, rotation vector, bounded 2 s window | `SensorManager` | none | on |
| ENVIRONMENT | Light, pressure, proximity, ambient temperature, humidity; absent sensors named individually | `SensorManager` | none | on |
| RF_BLE | Passive BLE advertisements, 10 s deadline, address hashed, name only with CONNECT | `BluetoothLeScanner.startScan` | `BLUETOOTH_SCAN` (`neverForLocation`), optional `BLUETOOTH_CONNECT` | off |
| RF_WIFI | Passive Wi-Fi scan results, opt-in only, throttle reported as `SCAN_THROTTLED` | `WifiManager.getScanResults` | `ACCESS_FINE_LOCATION`, `NEARBY_WIFI_DEVICES` (API 33+) | off |
| ATTEST | Seal A certificate chain, attestation extension fields, Build fingerprint/model/patch | `KeyStore.getCertificateChain`, Android key attestation extension | none | on |
| POSTURE | Device lock, biometric availability, boot count, app-scoped ID hash, screen, battery saver | `KeyguardManager`, `BiometricManager`, `Settings`, `PowerManager` | none | on |
| CLOCK_INTEGRITY | Paired wall-clock and monotonic samples, observed divergence | `System.currentTimeMillis`, `SystemClock.elapsedRealtime` | none | on |

No camera, microphone, contacts, `READ_PHONE_STATE`, body sensors, activity recognition, or whole-storage permission is declared. Location is declared only for the opt-in RF_WIFI group and is requested only from that group's control. Nothing is requested at launch.
