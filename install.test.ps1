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
    $original = (Get-FileHash -LiteralPath $executable).Hash
    foreach ($name in 'pomcp-worker.exe', 'LICENSE', 'THIRD-PARTY.txt') {
        if (!(Test-Path -LiteralPath (Join-Path $directory $name) -PathType Leaf)) {
            throw "Missing $name"
        }
    }

    Remove-Item -LiteralPath (Join-Path $directory 'LICENSE')
    $installer | Invoke-Expression
    if (!(Test-Path -LiteralPath (Join-Path $directory 'LICENSE'))) { throw 'Update failed' }

    function Invoke-RestMethod { @{ tag_name = '@zgeoff/pomcp@0.1.0' } }
    function Invoke-WebRequest([string]$Uri, [switch]$UseBasicParsing, [string]$OutFile) {
        if ($Uri.EndsWith('/SHA256SUMS')) {
            Set-Content -LiteralPath $OutFile -Value (('0' * 64) + '  pomcp-v0.1.0-win32-x64.zip')
        } else {
            Set-Content -LiteralPath $OutFile -Value 'truncated'
        }
    }

    try {
        $installer | Invoke-Expression
        throw 'Accepted a corrupt update'
    } catch {
        if ($_.Exception.Message -notlike '*does not match SHA256SUMS*') { throw }
        Write-Host $_.Exception.Message
    }
    if ((Get-FileHash -LiteralPath $executable).Hash -ne $original) { throw 'Lost previous install' }
    if (@(Get-ChildItem -LiteralPath $env:LOCALAPPDATA -Force).Count -ne 1) { throw 'Left temporary files' }
    & $executable doctor --human
    if ($LASTEXITCODE -ne 0) { throw 'Cannot run installed worker' }
} finally {
    $env:LOCALAPPDATA = $local
    $env:POMCP_CACHE = $cache
    Remove-Item -LiteralPath $root -Recurse -Force
}
