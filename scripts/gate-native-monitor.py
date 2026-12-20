#!/usr/bin/env python3
# Derives the native monitor's expected classes from the Kotlin sources that were
# compiled into the APK, then asserts each one is present in the APK's dex.
# Run from the repository root after the debug APK is built.
import json
import os
import re
import sys
import zipfile

APK = 'cap/android/app/build/outputs/apk/debug/app-debug.apk'


def fail(msg):
    print('GATE FAIL: ' + msg)
    sys.exit(1)


if not os.path.isfile(APK):
    fail(APK + ' is missing, so the native monitor cannot be checked')

with open('native/capacitor.config.json', encoding='utf-8') as fh:
    cfg = json.load(fh)
appid = cfg.get('appId')
if not appid:
    fail('native/capacitor.config.json has no appId, so the app source directory cannot be derived')

apppkg = appid.replace('.', '/')
kt_main = 'cap/android/app/src/main/java/' + apppkg + '/MainActivity.kt'
java_main = 'cap/android/app/src/main/java/' + apppkg + '/MainActivity.java'

if os.path.exists(java_main):
    fail(java_main + ' still exists; the wiring did not replace the generated Java activity, so the bridge is not registered')
if not os.path.exists(kt_main):
    fail(kt_main + ' is missing; the Kotlin MainActivity that registers the bridge was not generated')

roots = ['cap/csslabs-sdk/src/main/java', 'cap/android/app/src/main/java']
sources = []
for root in roots:
    for base, dirs, files in os.walk(root):
        for name in files:
            if name.endswith('.kt') or name.endswith('.java'):
                sources.append(os.path.join(base, name))
if len(sources) == 0:
    fail('no Kotlin or Java sources were found under ' + ', '.join(roots))

pkgre = re.compile(r'^package\s+([A-Za-z0-9_.]+)', re.M)
typere = re.compile(
    r'^(?:(?:public|private|internal|protected|open|data|sealed|abstract|enum|value|inline|annotation|inner)\s+)*'
    r'(?:class|object|interface)\s+([A-Za-z_][A-Za-z0-9_]*)'
)

expected = {}
for path in sorted(sources):
    with open(path, encoding='utf-8') as fh:
        text = fh.read()
    m = pkgre.search(text)
    if not m:
        fail(path + ' declares no package, so the class it compiles to cannot be derived')
    pkg = m.group(1)
    for line in text.splitlines():
        if line[:1] == ' ' or line[:1] == '\t':
            continue
        mm = typere.match(line)
        if mm:
            expected[pkg + '.' + mm.group(1)] = path

if len(expected) == 0:
    fail('no top-level type was derived from the sources, so this gate would assert nothing')

with zipfile.ZipFile(APK) as zf:
    dexes = sorted(n for n in zf.namelist() if re.match(r'classes\d*\.dex$', n))
    if len(dexes) == 0:
        fail('the APK carries no classes*.dex entry')
    blob = b''.join(zf.read(n) for n in dexes)

print('dex entries: ' + ', '.join(dexes) + ' (' + str(len(blob)) + ' bytes)')

missing = []
for fq in sorted(expected):
    desc = ('L' + fq.replace('.', '/') + ';').encode('utf-8')
    if desc not in blob:
        missing.append(fq)
if missing:
    fail('these top-level types were declared in the compiled sources but their dex descriptor is absent: ' + ', '.join(missing))
print('GATE OK: all ' + str(len(expected)) + ' top-level types declared in the csslabs-sdk and app sources are present in the compiled dex')

bridge = 'cap/android/app/src/main/java/io/aegis/monitor/NativeBridge.kt'
with open(bridge, encoding='utf-8') as fh:
    nb = fh.read()
bmethods = re.findall(r'@JavascriptInterface\s+fun\s+([A-Za-z_][A-Za-z0-9_]*)', nb)
if len(bmethods) == 0:
    fail('NativeBridge.kt declares no @JavascriptInterface method, so the bridge exposes nothing')
absent = [m for m in bmethods if m.encode('utf-8') not in blob]
if absent:
    fail('the bridge method names are absent from the dex: ' + ', '.join(absent))
print('GATE OK: the compiled dex carries all ' + str(len(bmethods)) + ' @JavascriptInterface methods of NativeBridge.kt: ' + ', '.join(bmethods))

with open(kt_main, encoding='utf-8') as fh:
    kt = fh.read()
iface = None
for line in kt.splitlines():
    if 'addJavascriptInterface' in line:
        mm = re.search(r'"([A-Za-z_][A-Za-z0-9_]*)"\s*\)', line)
        if mm:
            iface = mm.group(1)
if iface is None:
    fail(kt_main + ' does not call addJavascriptInterface with a string literal name, so no bridge is exposed to the page')
if iface.encode('utf-8') not in blob:
    fail('the interface name ' + iface + ' is not a string in the compiled dex')

page = 'cap/www/monitor/sensors.js'
if not os.path.isfile(page):
    fail(page + ' is missing from the staged web root, so the page that should reach the bridge is absent')
with open(page, encoding='utf-8') as fh:
    js = fh.read()
if ('env.' + iface) not in js:
    fail('MainActivity registers the interface as ' + iface + ' but the shipped monitor page does not read env.' + iface + ', so the page would never reach the bridge')
print('GATE OK: the shipped page reads env.' + iface + ', the same name MainActivity registers as a JavaScript interface')
print('NATIVE MONITOR GATE: PASS')
