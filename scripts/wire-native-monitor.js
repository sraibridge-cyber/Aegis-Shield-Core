'use strict';
// Patches the generated Capacitor Android project (cap/android) so it compiles
// the CSS Labs SDK and the native monitor bridge into the AEGIS app.
// Run by scripts/wire-native-monitor.sh after `npx cap add android`.
import fs from 'node:fs';

const fail = (m) => { console.error('::error::' + m); process.exit(1); };
const cfg = JSON.parse(fs.readFileSync('native/capacitor.config.json', 'utf8'));
if (!cfg.appId || typeof cfg.appId !== 'string') fail('native/capacitor.config.json has no string appId');

// 1. csslabs-sdk as a module of the generated Android project.
const settings = 'cap/android/settings.gradle';
let st = fs.readFileSync(settings, 'utf8');
if (!st.includes("include ':csslabs-sdk'")) {
  st += "\ninclude ':csslabs-sdk'\nproject(':csslabs-sdk').projectDir = new File(rootDir, '../csslabs-sdk')\n";
  fs.writeFileSync(settings, st);
}

// 2. The SDK is Kotlin. Put the Kotlin Gradle plugin the android-monitor project
//    uses on the buildscript classpath the Capacitor template already declares.
const buildGradle = 'cap/android/build.gradle';
let bg = fs.readFileSync(buildGradle, 'utf8');
if (!bg.includes('kotlin-gradle-plugin')) {
  const m = bg.match(/buildscript\s*\{[\s\S]*?dependencies\s*\{/);
  if (!m) fail('cap/android/build.gradle has no buildscript dependencies block');
  bg = bg.replace(m[0], m[0] + "\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.24'");
  fs.writeFileSync(buildGradle, bg);
}

// 3. Apply Kotlin and the SDK to the app, and set the Kotlin JVM target to the
//    same 17 the template compiles Java for.
const appGradle = 'cap/android/app/build.gradle';
let ag = fs.readFileSync(appGradle, 'utf8');
if (!ag.includes("apply plugin: 'kotlin-android'")) {
  if (!ag.includes("apply plugin: 'com.android.application'")) fail('cap/android/app/build.gradle does not apply com.android.application');
  ag = ag.replace("apply plugin: 'com.android.application'", "apply plugin: 'com.android.application'\napply plugin: 'kotlin-android'");
}
if (!ag.includes("project(':csslabs-sdk')")) {
  const di = ag.indexOf('dependencies {');
  if (di === -1) fail('cap/android/app/build.gradle has no dependencies block');
  ag = ag.slice(0, di + 'dependencies {'.length) + "\n    implementation project(':csslabs-sdk')" + ag.slice(di + 'dependencies {'.length);
}
if (!ag.includes('kotlinOptions')) {
  const ai = ag.indexOf('android {');
  if (ai === -1) fail('cap/android/app/build.gradle has no android block');
  ag = ag.slice(0, ai + 'android {'.length) + '\n    kotlinOptions { jvmTarget = "17" }' + ag.slice(ai + 'android {'.length);
}
fs.writeFileSync(appGradle, ag);

// 4. Replace the generated empty MainActivity with one that opens the SDK monitor
//    (this starts IndicatorWatch) and attaches NativeBridge to the Capacitor
//    WebView under the name the shipped monitor page reads.
const pkgPath = cfg.appId.split('.').join('/');
const base = 'cap/android/app/src/main/java/' + pkgPath;
const javaMain = base + '/MainActivity.java';
if (!fs.existsSync(javaMain)) fail('expected the generated ' + javaMain);
fs.rmSync(javaMain);
const kt = [
  'package ' + cfg.appId,
  '',
  'import android.Manifest',
  'import android.content.pm.PackageManager',
  'import android.os.Build',
  'import android.os.Bundle',
  'import com.getcapacitor.BridgeActivity',
  'import io.aegis.monitor.MonitorHolder',
  'import io.aegis.monitor.MonitorService',
  'import io.aegis.monitor.NativeBridge',
  'import io.csslabs.sdk.CssLabsMonitor',
  '',
  'class MainActivity : BridgeActivity() {',
  '    private var monitor: CssLabsMonitor? = null',
  '',
  '    override fun onCreate(savedInstanceState: Bundle?) {',
  '        super.onCreate(savedInstanceState)',
  '        val m = MonitorHolder.get(applicationContext)',
  '        monitor = m',
  '        getBridge().getWebView().addJavascriptInterface(NativeBridge(this, m), "AegisNative")',
  '        if (m.granted().isNotEmpty()) {',
  '            MonitorService.start(applicationContext)',
  '            askNotificationPermission()',
  '        }',
  '    }',
  '',
  '    private fun askNotificationPermission() {',
  '        if (Build.VERSION.SDK_INT >= 33) {',
  '            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {',
  '                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 44)',
  '            }',
  '        }',
  '    }',
  '}',
  ''
].join('\n');
fs.writeFileSync(base + '/MainActivity.kt', kt);
console.log('NATIVE WIRING WRITTEN: csslabs-sdk module + kotlin-android + MainActivity.kt');
