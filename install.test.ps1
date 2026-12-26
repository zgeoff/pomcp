$ErrorActionPreference = 'Stop'
$local = $env:LOCALAPPDATA
$cache = $env:POMCP_CACHE
$root = Join-Path ([IO.Path]::GetTempPath()) ("pomcp test " + [guid]::NewGuid())
$env:LOCALAPPDATA = Join-Path $root 'Local'
$env:POMCP_CACHE = Join-Path $root 'cache'
$directory = Join-Path $env:LOCALAPPDATA 'pomcp'
$installer = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'install.ps1')

New-Item -ItemType Directory -Path $env:LOCALAPPDATA | Out-Null
try {
    Write-Host "Installing stable with PowerShell $($PSVersionTable.PSVersion)"
    $installer | Invoke-Expression
    $executable = Join-Path $directory 'pomcp.exe'
    foreach ($name in 'pomcp-worker.exe', 'LICENSE', 'THIRD-PARTY.txt') {
        if (!(Test-Path -LiteralPath (Join-Path $directory $name) -PathType Leaf)) {
            throw "Missing $name"
        }
    }

    $archive = 'pomcp-v0.1.0-win32-x64.zip'
    $zip = Join-Path $root $archive
    $files = 'pomcp.exe', 'pomcp-worker.exe', 'LICENSE', 'THIRD-PARTY.txt'
    Compress-Archive -LiteralPath ($files | ForEach-Object { Join-Path $directory $_ }) -DestinationPath $zip
    $hash = (Get-FileHash -LiteralPath $zip).Hash
    Set-Content -LiteralPath (Join-Path $root 'SHA256SUMS') -Value "$hash  $archive"
    function Invoke-RestMethod { @{ tag_name = '@zgeoff/pomcp@0.1.0' } }
    function Invoke-WebRequest([string]$Uri, [switch]$UseBasicParsing, [string]$OutFile) {
        Copy-Item -LiteralPath (Join-Path $root (Split-Path $Uri -Leaf)) -Destination $OutFile
    }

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
    $env:POMCP_CACHE = $cache
    Remove-Item -LiteralPath $root -Recurse -Force
}
