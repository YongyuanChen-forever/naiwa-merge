param(
  [ValidateSet('web-mobile', 'wechatgame')]
  [string]$Target = 'web-mobile',
  [ValidatePattern('^wx[0-9a-f]{16}$')]
  [string]$AppId = 'wxe6f73e9e2dfddd70',
  [string]$CreatorPath = 'D:\Software\CocosCreator-3.8.8\CocosCreator.exe',
  [switch]$DebugBuild,
  [switch]$ReviewDiagnostics,
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9_-]*$')]
  [string]$OutputName = ('naiwa-v353-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
)

$ErrorActionPreference = 'Stop'

function Remove-EmptyGeneratedCondition {
  param([pscustomobject]$ProjectConfig)

  $condition = $ProjectConfig.PSObject.Properties['condition']
  if (!$condition -or $condition.Value -isnot [pscustomobject]) { return $false }
  $entries = @($condition.Value.PSObject.Properties)
  if (!$entries.Count) { return $false }
  foreach ($entry in $entries) {
    if ($entry.Value -isnot [pscustomobject]) { return $false }
    $fields = $entry.Value.PSObject.Properties
    $list = $fields['list']
    $current = $fields['current']
    if (!$list -or $list.Value -isnot [array] -or $list.Value.Length -ne 0 -or
        !$current -or ($current.Value -isnot [int] -and $current.Value -isnot [long]) -or $current.Value -ne -1) {
      return $false
    }
    foreach ($field in $fields) {
      if ($field.Name -in @('list', 'current')) { continue }
      if ($field.Name -ne 'currentL' -or
          ($field.Value -isnot [int] -and $field.Value -isnot [long]) -or $field.Value -ne -1) {
        return $false
      }
    }
  }
  $ProjectConfig.PSObject.Properties.Remove('condition')
  return $true
}

function Set-NaiwaFirstScreen {
  param([string]$ScriptPath, [string]$ArtworkPath)

  # These lines belong to the pinned Creator 3.8.8 first-screen template. Keep its GL, progress and handoff lifecycle.
  $source = [IO.File]::ReadAllText($ScriptPath)
  $replacements = [ordered]@{
    'let bgColor = \[[^]]+\];' = 'let bgColor = [255 / 255, 243 / 255, 220 / 255, 1];'
    'let progressBarColor = \[[^]]+\];' = 'let progressBarColor = [103 / 255, 144 / 255, 93 / 255, 1];'
    'let progressBackground = \[[^]]+\];' = 'let progressBackground = [232 / 255, 215 / 255, 182 / 255, 1];'
    'let useDefaultLogo = true;' = 'let useDefaultLogo = false;'
    "let logoName = 'logo\.png';" = "let logoName = '$ArtworkPath';"
    'const heightOffset = -0\.8;' = 'const heightOffset = -0.47;'
    'const heightRatio = 1\.0 \* 0\.185 \* displayRatio;\s+const widthRatio = image\.width \* \(canvas\.height \* 0\.185 / image\.height\) / canvas\.width \* displayRatio;' = ('const widthRatio = Math.min(0.76, canvas.height * 0.65 / canvas.width);' + "`n    " + 'const heightRatio = widthRatio * canvas.width * image.height / (canvas.height * image.width);')
    '(updateLogoTexture\(\);\s+\}\))\.then\(\(\) => \{' = '$1.catch(() => { useLogo = false; }).then(() => {'
  }
  foreach ($change in $replacements.GetEnumerator()) {
    if ([regex]::Matches($source, $change.Key).Count -ne 1) { throw "Unexpected Creator first-screen template: $($change.Key)" }
    $source = [regex]::Replace($source, $change.Key, $change.Value)
  }
  [IO.File]::WriteAllText($ScriptPath, $source, [Text.UTF8Encoding]::new($false))
}

function Remove-NaiwaUnusedTemplateLogo {
  param([string]$OutputFolder, [string]$ArtworkPath)

  # Creator 3.8.8 always exports this stock logo, even after we have
  # redirected first-screen.js to the verified launch illustration.
  $logo = Join-Path $OutputFolder 'logo.png'
  if (!(Test-Path -LiteralPath $logo -PathType Leaf)) { return 0 }
  $file = Get-Item -LiteralPath $logo
  if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { return 0 }
  if ((Get-FileHash -LiteralPath $logo -Algorithm SHA256).Hash -ne '9e6a5832c6bc9c5f2da97dc54d916fd257a6ab35e9ffd57dbe88c435bd535940') { return 0 }
  $screen = [IO.File]::ReadAllText((Join-Path $OutputFolder 'first-screen.js'))
  if (!$screen.Contains("let logoName = '$ArtworkPath';") -or !$screen.Contains('let useDefaultLogo = false;') -or
      !(Test-Path -LiteralPath (Join-Path $OutputFolder $ArtworkPath) -PathType Leaf)) { return 0 }
  foreach ($script in (Get-ChildItem -LiteralPath $OutputFolder -Recurse -File)) {
    if ($script.Extension -in '.js','.cjs','.mjs','.json' -and [IO.File]::ReadAllText($script.FullName) -match 'logo\.png') { return 0 }
  }
  Remove-Item -LiteralPath $logo -ErrorAction Stop
  return $file.Length
}

$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$releaseConfig = Get-Content -LiteralPath (Join-Path $root 'assets\scripts\physics-v2\NaiwaRelease.ts') -Raw -Encoding utf8
$rankFlag = [regex]::Match($releaseConfig, '(?m)^\s*friendsRankEnabled:\s*(true|false),\s*$')
if (!$rankFlag.Success) { throw 'The release configuration must explicitly set friendsRankEnabled.' }
$rankEnabled = $rankFlag.Groups[1].Value -ceq 'true'
$out = Join-Path (Join-Path $root 'build') $OutputName
if (Test-Path -LiteralPath $out) {
  throw "Output path is already in use: $out"
}
$creator = Get-Item -LiteralPath $CreatorPath
if ($creator.VersionInfo.ProductVersion -ne '3.8.8') {
  throw "Expected Cocos Creator 3.8.8, got $($creator.VersionInfo.ProductVersion)."
}

$sceneUrl = 'db://assets/scenes/NaiwaGame.scene'
$scene = Get-Content -LiteralPath (Join-Path $root 'assets\scenes\NaiwaGame.scene.meta') -Raw -Encoding utf8 | ConvertFrom-Json
$tempFolder = Join-Path $root 'temp'
New-Item -ItemType Directory -Path $tempFolder -Force | Out-Null
$configPath = Join-Path $tempFolder ('build-' + $OutputName + '.json')
$config = @{
  taskName = $Target
  platform = $Target
  outputName = $OutputName
  startScene = $scene.uuid
  scenes = @(@{ uuid = $scene.uuid; url = $sceneUrl })
  debug = [bool]$DebugBuild
  showFPS = $false
  mainBundleIsRemote = $false
  mainBundleCompressionType = 'merge_dep'
}
if ($Target -eq 'wechatgame') {
  $config.packages = @{
    wechatgame = @{
      appid = $AppId
      orientation = 'portrait'
      separateEngine = $false
      buildOpenDataContextTemplate = $false
    }
  }
}

[IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
$arguments = @('--project', ('"{0}"' -f $root), '--build', ('"configPath={0}"' -f $configPath))
$process = Start-Process -FilePath $creator.FullName -ArgumentList $arguments -WindowStyle Hidden -PassThru
$process.WaitForExit()
if ($process.ExitCode -ne 36) {
  throw "Cocos Creator returned $($process.ExitCode). See the Creator logs for $OutputName."
}
$settingsPath = Join-Path $out 'src\settings.json'
$settings = Get-Content -LiteralPath $settingsPath -Raw -Encoding utf8 | ConvertFrom-Json
if ($settings.CocosEngine -cne '3.8.8' -or $settings.launch.launchScene -cne $sceneUrl) {
  throw 'The build does not start at NaiwaGame.'
}
# Web should hand off to the scene cover on readiness instead of displaying the two-second default engine splash.
$settings.splashScreen.totalTime = 0
$settings.splashScreen.logo = @{ type = 'none' }
[IO.File]::WriteAllText($settingsPath, ($settings | ConvertTo-Json -Depth 24 -Compress), [Text.UTF8Encoding]::new($false))
$sourceArtwork = Get-Item -LiteralPath (Join-Path $root 'assets\resources\naiwa-launch.png')
$artworkHash = (Get-FileHash -LiteralPath $sourceArtwork.FullName -Algorithm SHA256).Hash
$resourcesFolder = Join-Path $out 'assets\resources\native'
$packedArtwork = @(Get-ChildItem -LiteralPath $resourcesFolder -Recurse -File -Filter '*.png' | Where-Object {
  $_.Length -eq $sourceArtwork.Length -and (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash -ceq $artworkHash
})
if ($packedArtwork.Count -ne 1) { throw 'Expected one copy of the launch illustration in the main package resources.' }
$artworkUrl = $packedArtwork[0].FullName.Substring($out.Length + 1).Replace('\', '/')
# wx.shareAppMessage resolves a package-relative image from the output root.
$shareCover = 'naiwa-share-cover.png'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot $shareCover) -Destination (Join-Path $out $shareCover) -ErrorAction Stop
if ($ReviewDiagnostics) {
  $scriptName = if ($Target -eq 'wechatgame') { 'game.js' } else { 'index.js' }
  $entryScript = Join-Path $out $scriptName
  $source = [IO.File]::ReadAllText($entryScript)
  [IO.File]::WriteAllText($entryScript, ('globalThis.__NAIWA_REVIEW__ = true;' + "`n" + $source), [Text.UTF8Encoding]::new($false))
}
$emptyConditionRemoved = $false
$removedLogoBytes = 0
$mainBytes = $null
$roleBytes = $null
$openDataBytes = $null
if ($Target -eq 'wechatgame') {
  $entry = Join-Path $out 'game.js'
  # The native early screen and the Cocos overlay read the same packaged image. An image error still hands off to Cocos.
  Set-NaiwaFirstScreen (Join-Path $out 'first-screen.js') $artworkUrl
  & node (Join-Path $PSScriptRoot 'guard-boot.cjs') $out | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'M2A boot checks failed.' }
  $projectPath = Join-Path $out 'project.config.json'
  $gamePath = Join-Path $out 'game.json'
  $project = Get-Content -LiteralPath $projectPath -Raw -Encoding utf8 | ConvertFrom-Json
  $game = Get-Content -LiteralPath $gamePath -Raw -Encoding utf8 | ConvertFrom-Json
  if ($project.appid -cne $AppId -or $project.compileType -cne 'game' -or $game.deviceOrientation -cne 'portrait') {
    throw 'Invalid WeChat identity, project type or orientation.'
  }
  $openDataRoot = Join-Path $out 'openDataContext'
  if ($rankEnabled) {
    $openDataSource = Join-Path $PSScriptRoot 'open-data-context\index.js'
    $openDataEntry = Join-Path $openDataRoot 'index.js'
    New-Item -ItemType Directory -Path $openDataRoot -ErrorAction Stop | Out-Null
    Copy-Item -LiteralPath $openDataSource -Destination $openDataEntry -ErrorAction Stop
    $game | Add-Member -MemberType NoteProperty -Name 'openDataContext' -Value 'openDataContext' -Force
    [IO.File]::WriteAllText($gamePath, ($game | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))
    if ((Get-FileHash -LiteralPath $openDataEntry -Algorithm SHA256).Hash -cne (Get-FileHash -LiteralPath $openDataSource -Algorithm SHA256).Hash) {
      throw 'The WeChat open data context entry differs from source.'
    }
    $openDataBytes = (Get-Item -LiteralPath $openDataEntry).Length
  } else {
    if ((Test-Path -LiteralPath $openDataRoot) -or $game.PSObject.Properties['openDataContext']) {
      throw 'The no-rank release must not include any open data domain.'
    }
    $openDataBytes = 0
  }
  # The simulator can validate these inactive Cocos defaults as a Mini Program page.
  $emptyConditionRemoved = Remove-EmptyGeneratedCondition $project
  $releaseVersion = [regex]::Match($releaseConfig, "(?m)^\s*version:\s*'(\d+\.\d+\.\d+)'")
  if (!$releaseVersion.Success) { throw 'Missing client version.' }
  $project.projectname = 'naiwa-ocean-' + $releaseVersion.Groups[1].Value
  [IO.File]::WriteAllText($projectPath, ($project | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))
  $rolePackage = @($game.subPackages | Where-Object { $_.name -eq 'naiwa-characters' })
  if ($rolePackage.Count -ne 1 -or $rolePackage[0].root.TrimEnd('/') -ne 'subpackages/naiwa-characters') {
    throw 'The local role subpackage is missing or is rooted at an unexpected path.'
  }
  $roleFolder = Join-Path $out 'subpackages\naiwa-characters'
  $roleFiles = @(Get-ChildItem -LiteralPath $roleFolder -Recurse -File)
  $rolePngs = @($roleFiles | Where-Object Extension -eq '.png')
  if ($rolePngs.Count -ne 11) {
    throw 'Expected eight portraits, original frog atlas, rabbit thumbnail and ocean-family atlas.'
  }
  $oceanHash = (Get-FileHash -LiteralPath (Join-Path $root 'assets\naiwa-characters\ocean-family.png') -Algorithm SHA256).Hash
  if (@($rolePngs | Where-Object { (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash -ceq $oceanHash }).Count -ne 1) {
    throw 'Ocean family atlas missing or duplicated.'
  }
  $rabbitIcon = (Get-FileHash -LiteralPath (Join-Path $root 'assets\naiwa-characters\lv06-icon.png') -Algorithm SHA256).Hash
  if (@($rolePngs | Where-Object { (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash -ceq $rabbitIcon }).Count -ne 1) {
    throw 'Expected the original rabbit thumbnail PNG exactly once in the role subpackage.'
  }
  if (@($roleFiles | Where-Object Extension -eq '.mp3').Count -ne 6) {
    throw 'Expected the matching source audio in the role subpackage.'
  }
  foreach ($clip in @('bgm.mp3','frog-laugh-voice.mp3','pool.mp3','star.mp3','cue.mp3','sling.mp3')) {
    $hash = (Get-FileHash -LiteralPath (Join-Path $root ('assets\naiwa-characters\' + $clip)) -Algorithm SHA256).Hash
    if (@($roleFiles | Where-Object { $_.Extension -eq '.mp3' -and (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash -ceq $hash }).Count -ne 1) { throw "Missing $clip in role package." }
  }
  $roleBytes = ($roleFiles | Measure-Object -Property Length -Sum).Sum
  $orchardFolder = Join-Path $out 'subpackages\naiwa-orchard'
  if (@($game.subPackages | Where-Object { $_.name -eq 'naiwa-orchard' -and $_.root.TrimEnd('/') -eq 'subpackages/naiwa-orchard' }).Count -ne 1) { throw 'Farm audio bundle missing.' }
  # The meadow uses the full painted lane and house atlas in world coordinates.
  Add-Type -AssemblyName System.Drawing
  if ((Get-FileHash -LiteralPath (Join-Path $root 'assets\naiwa-orchard\big-barn.jpg')).Hash -ne '9e1ac5e82a52a7039ad65c50521a1ea2598765e8beabd14a76403bd63a64b944') { throw 'Restore the original 1.1.19 red barn.' }
  $ground = [Drawing.Image]::FromFile((Join-Path $root 'assets\naiwa-orchard\big-barn.jpg'))
  try {
    if ($ground.Width -ne 864 -or $ground.Height -ne 1152) { throw 'Unexpected size for restored red barn.' }
  } finally { $ground.Dispose() }
  # The village, pasture, animal and picnic textures are loaded by the same farm-only bundle.
  $farmMedia = @(Get-ChildItem -LiteralPath $orchardFolder -Recurse -File | Where-Object { $_.Extension -in '.jpg','.png','.mp3' })
  foreach ($image in @('milk-valley.jpg', 'picnic-grove.jpg', 'riverbanks.jpg', 'riverside.png', 'big-barn.jpg', 'meadow-friends.png', 'summer-harvest.png', 'barn-friends.png', 'hill-friends.png', 'barn-wings.png', 'bloom-friends.png', 'hill-harvest.png', 'yard-river.mp3', 'yard-evening.mp3')) {
    $hash = (Get-FileHash -LiteralPath (Join-Path $root ('assets\naiwa-orchard\' + $image)) -Algorithm SHA256).Hash
    if (@($farmMedia | Where-Object { (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash -ceq $hash }).Count -ne 1) {
      throw "Missing or duplicate $image in farm subpackage."
    }
  }
  $orchardBytes = (Get-ChildItem -LiteralPath $orchardFolder -Recurse -File | Measure-Object -Property Length -Sum).Sum
  if ($orchardBytes -gt 4000000 -or $roleBytes -gt 4000000) { throw 'Subpackage exceeds 4 MB.' }
  $removedLogoBytes = Remove-NaiwaUnusedTemplateLogo $out $artworkUrl
  $mainFiles = @(Get-ChildItem -LiteralPath $out -Recurse -File | Where-Object { !$_.FullName.StartsWith($roleFolder + '\') -and !$_.FullName.StartsWith($orchardFolder + '\') })
  $mainBytes = ($mainFiles | Measure-Object -Property Length -Sum).Sum
  if ($mainBytes -gt 4000000) { throw "WeChat main package exceeds 4 MB ($mainBytes bytes)." }
} else {
  $entry = Join-Path $out 'index.html'
  [IO.File]::AppendAllText((Join-Path $out 'style.css'), "`nbody { background-color: #FFF3DC; }`n", [Text.UTF8Encoding]::new($false))
  if ($DebugBuild) {
    # Creator 3.8.8 enables its profiler in the Web debug entry even with showFPS disabled in the task.
    $applicationPath = Join-Path $out 'application.js'
    $application = [IO.File]::ReadAllText($applicationPath)
    $disabled = $application.Replace('this.showFPS = true;', 'this.showFPS = false;')
    if ($disabled -cne $application) {
      [IO.File]::WriteAllText($applicationPath, $disabled, [Text.UTF8Encoding]::new($false))
    }
  }
}
$files = @(Get-ChildItem -LiteralPath $out -Recurse -File)
[pscustomobject]@{
  Output = $out
  Target = $Target
  Engine = $settings.CocosEngine
  ExitCode = $process.ExitCode
  Scene = $sceneUrl
  ReviewDiagnostics = [bool]($ReviewDiagnostics -or $DebugBuild)
  FriendsRankEnabled = $rankEnabled
  EmptyConditionRemoved = $emptyConditionRemoved
  Files = $files.Count
  Bytes = ($files | Measure-Object -Property Length -Sum).Sum
  RemovedTemplateLogoBytes = $removedLogoBytes
  MainPackageBytes = $mainBytes
  FarmSubpackageBytes = $orchardBytes
  RoleSubpackageBytes = $roleBytes
  OpenDataContextBytes = $openDataBytes
  LaunchArtworkBytes = $sourceArtwork.Length
  LaunchArtworkSHA256 = $artworkHash
  LaunchArtworkPackagePath = $artworkUrl
  EntrySHA256 = (Get-FileHash -LiteralPath $entry -Algorithm SHA256).Hash
}
