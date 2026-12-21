$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).ProviderPath
$buildRoot = 'C:\lmr'
$sdkRoot = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$studioJava = 'C:\Program Files\Android\Android Studio\jbr'
$avdName = 'LetMeRep_API_36'

if (-not (Test-Path -LiteralPath (Join-Path $repoRoot 'apps\mobile\package.json'))) { throw 'Run this script from the LetMeRep checkout.' }
if (-not (Test-Path -LiteralPath (Join-Path $sdkRoot 'emulator\emulator.exe'))) { throw 'Android SDK is missing.' }
if (-not (Test-Path -LiteralPath (Join-Path $sdkRoot 'ndk\27.1.12297006'))) { throw 'Android NDK 27.1.12297006 is missing.' }
if (-not (Test-Path -LiteralPath $studioJava)) { throw 'Android Studio Java runtime is missing.' }

# CMake resolves subst paths for source files. The physical build copy must have
# a short path without spaces or its native link commands fail on Windows.
if (-not (Test-Path -LiteralPath $buildRoot)) { New-Item -ItemType Directory -Path $buildRoot | Out-Null }
$resolvedBuildRoot = (Resolve-Path -LiteralPath $buildRoot).ProviderPath
if (-not $resolvedBuildRoot.Equals($buildRoot, [StringComparison]::OrdinalIgnoreCase) -or
    (Get-Item -LiteralPath $buildRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw 'C:\lmr must be a physical directory.'
}
$mirrorMarker = Join-Path $buildRoot '.letmerep-build-mirror'
if ((Get-ChildItem -LiteralPath $buildRoot -Force | Select-Object -First 1) -and
    -not (Test-Path -LiteralPath $mirrorMarker) -and
    -not (Test-Path -LiteralPath (Join-Path $buildRoot 'apps\mobile\app.json'))) {
  throw 'C:\lmr already contains unrelated files.'
}
Set-Content -LiteralPath $mirrorMarker -Value $repoRoot -Encoding utf8

$oldLockHash = if (Test-Path -LiteralPath (Join-Path $buildRoot 'package-lock.json')) {
  (Get-FileHash -LiteralPath (Join-Path $buildRoot 'package-lock.json') -Algorithm SHA256).Hash
} else { '' }

# Keep local credentials out of the build copy. Metro runs in the checkout.
# Generated Android files and dependencies stay
# in the mirror so subsequent builds retain the debug keystore and Gradle caches.
& robocopy.exe $repoRoot $buildRoot /E /XD node_modules .git android ios .expo dist build coverage .next /XF .env .env.* /R:1 /W:1 /NFL /NDL /NJH /NJS
if ($LASTEXITCODE -gt 7) { throw "Copy to C:\lmr failed (robocopy exit $LASTEXITCODE)." }

$newLockHash = (Get-FileHash -LiteralPath (Join-Path $buildRoot 'package-lock.json') -Algorithm SHA256).Hash
if ($oldLockHash -ne $newLockHash -or -not (Test-Path -LiteralPath (Join-Path $buildRoot 'node_modules\expo'))) {
  Push-Location $buildRoot
  try { & npm ci; if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' } }
  finally { Pop-Location }
}

$prefix = 'S:\: => '
$mapping = @(& subst.exe | Where-Object { $_.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) })
if ($mapping) {
  $actual = [IO.Path]::GetFullPath($mapping[0].Substring($prefix.Length)).TrimEnd('\')
  $expected = [IO.Path]::GetFullPath($sdkRoot).TrimEnd('\')
  if (-not $actual.Equals($expected, [StringComparison]::OrdinalIgnoreCase)) { throw 'S: is mapped to another directory.' }
} else {
  if (Test-Path 'S:\') { throw 'S: is already in use.' }
  & subst.exe 'S:' $sdkRoot
  if ($LASTEXITCODE -ne 0) { throw 'Could not map Android SDK to S:.' }
}
$env:ANDROID_HOME = 'S:\'
$env:JAVA_HOME = $studioJava
$env:LETMEREP_CMAKE_STAGING = 'C:/lmr/cm'
$env:Path = "S:\platform-tools;S:\emulator;$env:Path"

$mobileRoot = Join-Path $buildRoot 'apps\mobile'
$nativeProject = Join-Path $mobileRoot 'android'
$prebuildMarker = Join-Path $buildRoot '.letmerep-prebuild-hash'
$configHash = @('apps\mobile\app.json', 'apps\mobile\plugins\withSqlcipherOpenSSL.js', 'package-lock.json') |
  ForEach-Object { (Get-FileHash -LiteralPath (Join-Path $buildRoot $_) -Algorithm SHA256).Hash }
$fingerprint = $configHash -join ':'
$previousFingerprint = if (Test-Path -LiteralPath $prebuildMarker) { Get-Content -LiteralPath $prebuildMarker -Raw } else { '' }
if (-not (Test-Path -LiteralPath $nativeProject) -or $previousFingerprint.Trim() -ne $fingerprint) {
  $debugKey = Join-Path $nativeProject 'app\debug.keystore'
  $savedKey = Join-Path $buildRoot '.letmerep-debug.keystore'
  if (Test-Path -LiteralPath $debugKey) { Copy-Item -LiteralPath $debugKey -Destination $savedKey -Force }
  Push-Location $mobileRoot
  try { & npx expo prebuild --platform android --no-install; if ($LASTEXITCODE -ne 0) { throw 'Expo prebuild failed.' } }
  finally { Pop-Location }
  if (Test-Path -LiteralPath $savedKey) { Copy-Item -LiteralPath $savedKey -Destination $debugKey -Force }
  Set-Content -LiteralPath $prebuildMarker -Value $fingerprint -Encoding ascii
}
Set-Content -LiteralPath (Join-Path $nativeProject 'local.properties') -Encoding ascii -Value @('sdk.dir=S:/', 'ndk.dir=S:/ndk/27.1.12297006')

$connected = & 'S:\platform-tools\adb.exe' devices
if (($connected -join "`n") -notmatch 'emulator-5554\s+device') {
  throw "Start $avdName in Android Studio Device Manager, then rerun this script."
}

Push-Location $mobileRoot
try { & npx expo run:android --no-bundler --device emulator-5554; if ($LASTEXITCODE -ne 0) { throw 'Android build failed.' } }
finally { Pop-Location }
