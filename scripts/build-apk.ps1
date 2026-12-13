param(
    [switch]$BumpVersion,
    [switch]$PublishCloud
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$LocalAndroidRoot = Join-Path $env:LOCALAPPDATA "Android"
$SdkPath = Join-Path $LocalAndroidRoot "Sdk"
$Utf8NoBom = New-Object System.Text.UTF8Encoding $false

# Locate JDK 21
$JdkDir = Get-ChildItem -Path $LocalAndroidRoot -Directory -Filter "jdk-21*" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($JdkDir) {
    $env:JAVA_HOME = $JdkDir.FullName
} elseif ($env:JAVA_HOME -and (Test-Path $env:JAVA_HOME)) {
    # use existing JAVA_HOME
} else {
    throw "لم يتم العثور على JDK 21 داخل $LocalAndroidRoot"
}

if (Test-Path $SdkPath) {
    $env:ANDROID_HOME = $SdkPath
    $env:ANDROID_SDK_ROOT = $SdkPath
} else {
    throw "لم يتم العثور على Android SDK داخل $SdkPath"
}

$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"

# Read & optionally bump version
$VersionJsonPath = Join-Path $RootDir "server\version.json"
$PublicVersionJsonPath = Join-Path $RootDir "client\public\version.json"
$VersionJsPath = Join-Path $RootDir "client\src\config\version.js"
$BuildGradlePath = Join-Path $RootDir "client\android\app\build.gradle"

$meta = @{ version = "1.0.0"; buildTime = (Get-Date).ToUniversalTime().ToString("o") }
if (Test-Path $VersionJsonPath) {
    $parsed = Get-Content $VersionJsonPath -Raw | ConvertFrom-Json
    if ($parsed.version) { $meta.version = $parsed.version }
}

if ($BumpVersion) {
    $parts = $meta.version.Split('.')
    $major = [int]$parts[0]
    $minor = [int]$parts[1]
    $patch = [int]$parts[2] + 1
    $meta.version = "$major.$minor.$patch"
}

$meta.buildTime = (Get-Date).ToUniversalTime().ToString("o")
$metaJsonStr = $meta | ConvertTo-Json
[System.IO.File]::WriteAllText($VersionJsonPath, $metaJsonStr, $Utf8NoBom)
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $PublicVersionJsonPath) | Out-Null
[System.IO.File]::WriteAllText($PublicVersionJsonPath, $metaJsonStr, $Utf8NoBom)
[System.IO.File]::WriteAllText($VersionJsPath, "export const APP_VERSION = '$($meta.version)';`n", $Utf8NoBom)

# Sync versionCode & versionName in build.gradle (UTF-8 without BOM!)
$gradleContent = [System.IO.File]::ReadAllText($BuildGradlePath, [System.Text.Encoding]::UTF8).TrimStart([char]0xFEFF)
$vParts = $meta.version.Split('.')
$vCode = ([int]$vParts[0] * 10000) + ([int]$vParts[1] * 100) + [int]$vParts[2]
if ($vCode -lt 1) { $vCode = 1 }
$gradleContent = $gradleContent -replace 'versionCode\s+\d+', "versionCode $vCode"
$gradleContent = $gradleContent -replace 'versionName\s+"[^"]+"', "versionName `"$($meta.version)`""
[System.IO.File]::WriteAllText($BuildGradlePath, $gradleContent, $Utf8NoBom)

Write-Host "`n==> بناء تطبيق مافيا الإصدار v$($meta.version)..." -ForegroundColor Cyan

# Build client & sync Capacitor directly from $RootDir (Vite resolves real path)
Set-Location $RootDir
npm run build:client
if ($LASTEXITCODE -ne 0) { throw "فشل بناء الواجهة الأمامية (Vite build)" }

Set-Location (Join-Path $RootDir "client")
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw "فشل مزامنة Capacitor Android" }

# Map an ASCII drive letter ONLY for Gradle/AAPT (avoids non-ASCII Arabic folder issues in gradlew.bat)
$mappedDrive = $null
foreach ($letter in @('M', 'N', 'P', 'Q', 'R', 'T', 'V', 'W', 'X', 'Y', 'Z')) {
    if (-not (Test-Path "${letter}:\")) {
        cmd /c "subst ${letter}: `"$RootDir`""
        if ($LASTEXITCODE -eq 0) {
            $mappedDrive = "${letter}:"
            break
        }
    }
}

$workRoot = if ($mappedDrive) { $mappedDrive } else { $RootDir }

try {
    Set-Location (Join-Path $workRoot "client\android")
    .\gradlew.bat assembleDebug --no-daemon
    if ($LASTEXITCODE -ne 0) { throw "فشل تجميع ملف الـ APK عبر Gradle" }

    $SourceApk = Join-Path $workRoot "client\android\app\build\outputs\apk\debug\app-debug.apk"
    $DestApk = Join-Path $RootDir "mafia-game.apk"
    Copy-Item -Path $SourceApk -Destination $DestApk -Force

    Write-Host "`n✅ تم بناء ملف الـ APK بنجاح!" -ForegroundColor Green
    Write-Host "   المسار: $DestApk" -ForegroundColor Yellow
    Write-Host "   الإصدار: v$($meta.version)`n" -ForegroundColor Yellow

    if ($PublishCloud) {
        $gitExe = "C:\Program Files\Git\cmd\git.exe"
        if (Test-Path $gitExe) {
            Write-Host "==> رفع التحديث إلى GitHub والسحابة..." -ForegroundColor Cyan
            Set-Location $RootDir
            & $gitExe add -A
            & $gitExe commit -m "Release v$($meta.version)"
            & $gitExe push origin main

            $tmpPages = Join-Path $env:TEMP "mafia_gh_pages"
            Remove-Item $tmpPages -Recurse -Force -ErrorAction SilentlyContinue
            New-Item -ItemType Directory -Force -Path $tmpPages | Out-Null
            Copy-Item -Path (Join-Path $RootDir "client\dist\*") -Destination $tmpPages -Recurse -Force
            New-Item -ItemType File -Force -Path (Join-Path $tmpPages ".nojekyll") | Out-Null

            Push-Location $tmpPages
            try {
                & $gitExe init -b gh-pages | Out-Null
                & $gitExe config user.name "mohanawas44-ux"
                & $gitExe config user.email "mohanawas44-ux@users.noreply.github.com"
                & $gitExe add -A
                & $gitExe commit -m "Deploy v$($meta.version)" | Out-Null
                & $gitExe remote add origin https://github.com/mohanawas44-ux/mafia-arabic-game.git
                & $gitExe push -f origin gh-pages
            } finally {
                Pop-Location
                Remove-Item $tmpPages -Recurse -Force -ErrorAction SilentlyContinue
            }
            Write-Host "✅ تم نشر التحديث v$($meta.version) أونلاين وسيصل إشعار التحديث لكل اللاعبين تلقائياً!" -ForegroundColor Green
        }
    }
}
finally {
    Set-Location $RootDir
    if ($mappedDrive) {
        cmd /c "subst $mappedDrive /d" | Out-Null
    }
}
