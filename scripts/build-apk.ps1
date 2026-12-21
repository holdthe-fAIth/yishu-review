# Build Android APK with the portable toolchain in .tools (no system-wide JDK/SDK needed).
# Default: release build (R8 minified + resource shrinking), signed with the debug keystore
# so it can overwrite-install the previous APK and keep local progress.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/build-apk.ps1 [-Debug]
param([switch]$Debug)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$jdk = Join-Path $root '.tools\jdk\jdk-17.0.13+11'
$sdk = Join-Path $root '.tools\android-sdk'
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version

if (-not (Test-Path $jdk)) { throw "Missing JDK: $jdk (see README 'APK' section)" }
if (-not (Test-Path $sdk)) { throw "Missing Android SDK: $sdk (see README 'APK' section)" }

$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
$env:Path = "$jdk\bin;" + $env:Path

Push-Location $root
try {
    Write-Host '== 1/4 Build web assets (vite build) =='
    if (Get-Command pnpm -ErrorAction SilentlyContinue) {
        pnpm build
    } elseif (Get-Command npm.cmd -ErrorAction SilentlyContinue) {
        & npm.cmd run build
    } else {
        & node scripts/copy-data.mjs
        & node node_modules\typescript\bin\tsc --noEmit
        & node node_modules\vite\bin\vite.js build
    }
    if ($LASTEXITCODE -ne 0) { throw 'vite build failed' }

    # Normal builds only change web assets: `cap copy` is enough (and faster). On a fresh
    # clone the generated Cordova plugin project is missing, so run the full `cap sync`.
    # Run `npx cap sync android` manually when Capacitor plugins/deps change.
    Write-Host '== 2/4 Copy web assets to Android project (cap copy/sync) =='
    $cordovaVars = Join-Path $root 'android\capacitor-cordova-android-plugins\cordova.variables.gradle'
    if (Test-Path $cordovaVars) {
        & node_modules\.bin\cap.cmd copy android
        if ($LASTEXITCODE -ne 0) { throw 'cap copy failed' }
    } else {
        & node_modules\.bin\cap.cmd sync android
        if ($LASTEXITCODE -ne 0) { throw 'cap sync failed' }
    }

    # The APK does not need PWA-only files: course data is bundled in the JS and the
    # service worker is skipped in native containers.
    Write-Host '== 3/4 Strip PWA-only assets from the Android project =='
    $public = Join-Path $root 'android\app\src\main\assets\public'
    foreach ($name in @('data', 'icons', 'favicon.svg', 'manifest.webmanifest', 'sw.js')) {
        $target = Join-Path $public $name
        if (Test-Path $target) { Remove-Item $target -Recurse -Force }
    }
    Get-ChildItem -Path $public -Filter 'workbox-*.js' -ErrorAction SilentlyContinue | Remove-Item -Force

    if ($Debug) {
        Write-Host '== 4/4 Build debug APK (gradle assembleDebug) =='
        Push-Location (Join-Path $root 'android')
        try {
            & .\gradlew.bat assembleDebug --no-daemon --console=plain
            if ($LASTEXITCODE -ne 0) { throw 'gradle assembleDebug failed' }
        }
        finally { Pop-Location }
        $apk = Join-Path $root 'android\app\build\outputs\apk\debug\app-debug.apk'
        $out = Join-Path $root "yishu-review-$version-debug.apk"
    }
    else {
        Write-Host '== 4/4 Build release APK (gradle assembleRelease, R8 + shrinkResources) =='
        Push-Location (Join-Path $root 'android')
        try {
            & .\gradlew.bat assembleRelease --no-daemon --console=plain
            if ($LASTEXITCODE -ne 0) { throw 'gradle assembleRelease failed' }
        }
        finally { Pop-Location }
        $apk = Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'
        $out = Join-Path $root "yishu-review-$version.apk"
    }
    if (-not (Test-Path $apk)) { throw "APK not found: $apk" }
    Copy-Item $apk $out -Force
    $size = [math]::Round((Get-Item $out).Length / 1MB, 2)
    $hash = (Get-FileHash $out -Algorithm SHA256).Hash.ToLower()
    Write-Host ''
    Write-Host "APK generated: $out"
    Write-Host "Size: $size MB"
    Write-Host "SHA256: $hash"
    Write-Host 'Install: send the APK to your phone via WeChat/QQ, tap it, allow "unknown sources".'
}
finally { Pop-Location }
