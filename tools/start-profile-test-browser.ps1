# Launch the local affiliate editor with the reader in a separate Edge test profile.
$ErrorActionPreference = 'Stop'
$edge = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path -LiteralPath $edge)) {
    $edge = Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'
}
$reader = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'profile-reader')).Path
$profile = Join-Path $env:TEMP 'Proovd-Affiliate-Test-Browser'
Start-Process -FilePath $edge -ArgumentList @(
    "--user-data-dir=""$profile""",
    "--load-extension=""$reader""",
    '--no-first-run',
    '--disable-sync',
    '--new-window',
    'http://localhost:5173/admin/creators'
)
