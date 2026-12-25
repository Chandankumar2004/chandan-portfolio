param(
  [Parameter(Mandatory = $true)][string]$SourceRoot,
  [string]$DestinationRoot = (Join-Path (Get-Location) 'public/lab-previews/christmas-magic-3d')
)

$ErrorActionPreference = 'Stop'
$source = (Resolve-Path -LiteralPath $SourceRoot).Path
$destination = (Resolve-Path -LiteralPath $DestinationRoot).Path
$staging = Join-Path ([System.IO.Path]::GetTempPath()) ('christmas-preview-staging-' + [guid]::NewGuid().ToString('N'))

New-Item -ItemType Directory -Path $staging -Force | Out-Null

Push-Location $source
try {
  npm ci --legacy-peer-deps
  npm run build
} finally {
  Pop-Location
}

$stagedAssets = Join-Path $staging 'assets'
New-Item -ItemType Directory -Path $stagedAssets -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $source 'dist/index.html') -Destination (Join-Path $staging 'index.html') -Force
Copy-Item -Path (Join-Path $source 'dist/assets/*.js') -Destination $stagedAssets -Force
Copy-Item -Path (Join-Path $source 'dist/assets/*.css') -Destination $stagedAssets -Force

$assets = Join-Path $destination 'assets'
Get-ChildItem -LiteralPath $assets -File | Remove-Item -Force
Copy-Item -LiteralPath (Join-Path $staging 'index.html') -Destination (Join-Path $destination 'index.html') -Force
Copy-Item -Path (Get-ChildItem -LiteralPath $stagedAssets -Filter '*.js' -File).FullName -Destination $assets -Force
Copy-Item -Path (Get-ChildItem -LiteralPath $stagedAssets -Filter '*.css' -File).FullName -Destination $assets -Force
$bridge = Join-Path (Get-Location) 'public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js'
if (Test-Path -LiteralPath $bridge) {
  $bridgeDestination = Join-Path $destination 'christmas-gift-bridge.js'
  if ((Resolve-Path -LiteralPath $bridge).Path -ne (Resolve-Path -LiteralPath $bridgeDestination).Path) {
    Copy-Item -LiteralPath $bridge -Destination $bridgeDestination -Force
  }
  $entry = Join-Path $destination 'index.html'
  $html = Get-Content -LiteralPath $entry -Raw
  if ($html -notmatch 'christmas-gift-bridge\.js') {
    $html = $html -replace '</body>', '<script src="./christmas-gift-bridge.js"></script></body>'
    Set-Content -LiteralPath $entry -Value $html -NoNewline
  }
}

Remove-Item -LiteralPath $staging -Recurse -Force

Write-Output "Built standalone Christmas preview from $source"
Write-Output "Copied generated assets to $destination"
