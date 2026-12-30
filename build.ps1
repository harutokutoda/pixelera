# Usage:  .\build.ps1 -Only dino-runner     (or no -Only to build all)
param([string[]]$Only)
$root = $PSScriptRoot
$rs = Join-Path $root "pixelera.rs"
if (-not (Test-Path $rs)) { throw "Put pixelera.rs next to build.ps1 first." }
if (-not (Select-String -Path $rs -Pattern "fn try_load" -Quiet)) { throw "That is the old pixelera.rs. Use the new copy." }
$env:CARGO_TARGET_DIR = Join-Path $root "target"   # shared, so libraries compile once
Get-ChildItem "$root\projects" -Directory | Where-Object { -not $Only -or $Only -contains $_.Name } | ForEach-Object {
    $id = $_.Name
    Copy-Item $rs "$($_.FullName)\src-tauri\src\pixelera.rs" -Force
    Push-Location $_.FullName
    cargo tauri icon logo.png
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "$id icon step failed." }
    cargo tauri build --no-bundle
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { throw "$id failed to build." }
    New-Item -ItemType Directory -Force "$root\games\$id" | Out-Null
    Copy-Item "$env:CARGO_TARGET_DIR\release\px-$id.exe" "$root\games\$id\$id.exe" -Force
    "{0}: {1:N1} MB" -f $id, ((Get-Item "$root\games\$id\$id.exe").Length / 1MB)
}
