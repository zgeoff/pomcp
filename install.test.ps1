$ErrorActionPreference = 'Stop'
$local = $env:LOCALAPPDATA
$installation = $env:POMCP_POB_DIR
$root = Join-Path ([IO.Path]::GetTempPath()) ("pomcp test " + [guid]::NewGuid())
$env:LOCALAPPDATA = Join-Path $root 'Local'
$directory = Join-Path $env:LOCALAPPDATA 'pomcp'
$installer = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'install.ps1')

New-Item -ItemType Directory -Path $env:LOCALAPPDATA | Out-Null
try {
    $env:POMCP_POB_DIR = Join-Path $root 'PoB2'
    New-Item -ItemType Directory -Path $env:POMCP_POB_DIR | Out-Null
    tar.exe -xf (Join-Path $PSScriptRoot 'dist/portable.zip') -C $env:POMCP_POB_DIR
    if ($LASTEXITCODE -ne 0) { throw 'Cannot extract the portable PoB2 fixture.' }

    Write-Host "Installing 0.1.0 with PowerShell $($PSVersionTable.PSVersion)"
    $fixture = '0.1.0'
    $archive = "pomcp-v$fixture-win32-x64.zip"
    $zip = Join-Path $root $archive
    $hash = '0299cb622aa9e1e8ad470a3ac9f3f55feefa5015792f1870d9cb7ffb4da5dc74'
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -UseBasicParsing "https://github.com/zgeoff/pomcp/releases/download/%40zgeoff/pomcp%400.1.0/$archive" -OutFile $zip
    Set-Content -LiteralPath (Join-Path $root 'SHA256SUMS') -Value "$hash  $archive"

    function Invoke-RestMethod { @{ tag_name = "@zgeoff/pomcp@$fixture" } }
    function Invoke-WebRequest([string]$Uri, [switch]$UseBasicParsing, [string]$OutFile) {
        Copy-Item -LiteralPath (Join-Path $root (Split-Path $Uri -Leaf)) -Destination $OutFile
    }

    $messages = $installer | Invoke-Expression 3>&1
    $messages | Write-Host
    $executable = Join-Path $directory 'pomcp.exe'
    foreach ($name in 'pomcp-worker.exe', 'LICENSE', 'THIRD-PARTY.txt') {
        if (!(Test-Path -LiteralPath (Join-Path $directory $name) -PathType Leaf)) {
            throw "Missing $name"
        }
    }

    $stable = & $executable version --human
    if ($LASTEXITCODE -ne 0) { throw 'Cannot run the stable executable' }
    if ($stable -notlike 'pomcp 0.1.0 *') { throw 'Unexpected fixture version' }
    if (!($messages -like 'PoB *') -and ($messages -join ' ') -notlike '*Rerun this installer*') {
        throw 'Missing guidance for users of 0.1.0'
    }

    $fixture = '0.2.0'
    $archive = "pomcp-v$fixture-win32-x64.zip"
    $zip = Join-Path $root $archive
    $built = Get-ChildItem -Path (Join-Path $PSScriptRoot 'dist/artifacts/pomcp-v*-win32-x64.zip')
    Copy-Item -LiteralPath $built.FullName -Destination $zip
    $hash = (Get-FileHash -LiteralPath $zip).Hash
    Set-Content -LiteralPath (Join-Path $root 'SHA256SUMS') -Value "$hash  $archive"
    [IO.Directory]::Move($directory, "$directory.previous")
    $installer | Invoke-Expression
    Copy-Item -LiteralPath $directory -Destination "$directory.previous" -Recurse
    $installer | Invoke-Expression
    if (Test-Path -LiteralPath "$directory.previous") { throw "Left backup after update" }
    $original = (Get-FileHash -LiteralPath $executable).Hash
    $license = Join-Path $directory 'LICENSE'
    Set-Content -LiteralPath $license -Value 'player notes'
    try {
        $installer | Invoke-Expression
        throw 'Replaced an unrelated file'
    } catch {
        if ($_.Exception.Message -notlike '*Files changed*') { throw }
        Write-Host $_.Exception.Message
    }
    if ((Get-Content -LiteralPath $license) -ne 'player notes') { throw 'Lost player notes' }

    Set-Content -LiteralPath $zip -Value 'truncated'
    try {
        $installer | Invoke-Expression
        throw 'Accepted a corrupt update'
    } catch {
        if ($_.Exception.Message -notlike '*does not match SHA256SUMS*') { throw }
        Write-Host $_.Exception.Message
    }
    if ((Get-FileHash -LiteralPath $executable).Hash -ne $original) { throw 'Lost previous install' }
    if (@(Get-ChildItem -LiteralPath $env:LOCALAPPDATA -Filter '.pomcp-*' -Force).Count -ne 0) { throw 'Left temporary files' }
    & $executable doctor --human
    if ($LASTEXITCODE -ne 0) { throw 'Cannot run installed worker' }
} finally {
    $env:LOCALAPPDATA = $local
    $env:POMCP_POB_DIR = $installation
    Remove-Item -LiteralPath $root -Recurse -Force
}
