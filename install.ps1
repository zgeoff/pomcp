& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    $architecture = $env:PROCESSOR_ARCHITEW6432
    if (!$architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
    if ([Environment]::OSVersion.Platform -ne 'Win32NT' -or $architecture -ne 'AMD64') {
        throw 'pomcp requires Windows x64. On Linux x64 use install.sh.'
    }

    $directory = Join-Path $env:LOCALAPPDATA 'pomcp'
    $temp = Join-Path $env:LOCALAPPDATA ('.pomcp-' + [guid]::NewGuid())
    $stage = Join-Path $temp 'bin'
    $previous = "$directory.previous"
    $files = 'pomcp.exe', 'pomcp-worker.exe', 'LICENSE', 'THIRD-PARTY.txt'
    function Get-InstallHashes($folder) {
        foreach ($file in $files) {
            $path = Join-Path $folder $file
            if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing file $path." }
            (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
        }
    }

    function Test-PreviousInstall {
        $backup = Get-Item -LiteralPath $previous -Force
        if (($backup.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
            !(Test-Path -LiteralPath (Join-Path $previous '.pomcp-install') -PathType Leaf)) {
            throw "Check $previous and move it aside before updating."
        }
        foreach ($item in Get-ChildItem -LiteralPath $previous -Force) {
            if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                $item.Name -notin ($files + '.pomcp-install')) {
                throw "Unexpected file $($item.Name). Check $directory and $previous before updating."
            }
        }
        $expected = Get-Content -LiteralPath (Join-Path $previous '.pomcp-install')
        if (($expected -join ',') -ne ((Get-InstallHashes $previous) -join ',')) {
            throw "Files changed. Check $directory and $previous before updating."
        }
    }

    if (Test-Path -LiteralPath $previous) {
        Test-PreviousInstall
        if (Test-Path -LiteralPath (Join-Path $directory '.pomcp-install') -PathType Leaf) {
            Remove-Item -LiteralPath $previous -Recurse -Force
        } else {
            [IO.Directory]::Move($previous, $directory)
        }
    }

    $updating = $false
    $protocol = [Net.ServicePointManager]::SecurityProtocol
    New-Item -ItemType Directory -Path $temp | Out-Null
    try {
        [Net.ServicePointManager]::SecurityProtocol = $protocol -bor [Net.SecurityProtocolType]::Tls12
        $release = Invoke-RestMethod -UseBasicParsing https://api.github.com/repos/zgeoff/pomcp/releases/latest
        if ($release.tag_name -cnotmatch '^@zgeoff/pomcp@([0-9]+\.[0-9]+\.[0-9]+)$') {
            throw 'Expected a stable @zgeoff/pomcp release on GitHub. Try again later.'
        }

        $version = $Matches[1]
        $archive = "pomcp-v$version-win32-x64.zip"
        $url = "https://github.com/zgeoff/pomcp/releases/download/%40zgeoff/pomcp%40$version"
        $zip = Join-Path $temp $archive
        $sums = Join-Path $temp SHA256SUMS
        Write-Host "Downloading $archive"
        Invoke-WebRequest -UseBasicParsing "$url/SHA256SUMS" -OutFile $sums
        $pattern = '^([0-9a-fA-F]{64})  ' + [regex]::Escape($archive) + '$'
        $entries = @(Select-String -LiteralPath $sums -Pattern $pattern -CaseSensitive)
        if ($entries.Count -ne 1) { throw "Expected one entry for $archive in SHA256SUMS." }
        Invoke-WebRequest -UseBasicParsing "$url/$archive" -OutFile $zip
        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $entries[0].Matches[0].Groups[1].Value) {
            throw "$archive does not match SHA256SUMS. Retry the download."
        }

        Expand-Archive -LiteralPath $zip -DestinationPath $stage
        if (@(Get-ChildItem -LiteralPath $stage -Force).Count -ne $files.Count) {
            throw "Expected four files in $archive. Check the release on GitHub."
        }
        Set-Content -LiteralPath (Join-Path $stage '.pomcp-install') -Value (Get-InstallHashes $stage)
        $PSNativeCommandUseErrorActionPreference = $false
        & (Join-Path $stage 'pomcp.exe') doctor --human
        if ($LASTEXITCODE -ne 0) {
            if ($version -ne '0.1.0') { throw 'Doctor failed. Fix the error above and rerun the installer.' }
            & (Join-Path $stage 'pomcp.exe') version --human
            if ($LASTEXITCODE -ne 0) { throw 'Cannot run pomcp.' }
            Write-Warning 'pomcp 0.1.0 cannot use installed PoB2. On a fresh install, calculations will not work.'
            Write-Warning 'For 0.1.0 only, run pomcp doctor --setup yourself if you want to download PoB sources.'
            Write-Warning 'Rerun this installer when a newer release is available, then run pomcp doctor.'
        }

        if (Test-Path -LiteralPath $directory) {
            $current = Get-Item -LiteralPath $directory -Force
            if (($current.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                !(Test-Path -LiteralPath (Join-Path $directory '.pomcp-install') -PathType Leaf)) {
                throw "Move $directory aside before installing."
            }
            $updating = $true
            [IO.Directory]::Move($directory, $previous)
            Test-PreviousInstall
        }
        [IO.Directory]::Move($stage, $directory)
        if ($updating) { Remove-Item -LiteralPath $previous -Force -Recurse }
        Write-Host "Installed pomcp $version to $directory\pomcp.exe"
        Write-Host 'For this shell, run: $env:Path = "$env:LOCALAPPDATA\pomcp;$env:Path"'
    } finally {
        [Net.ServicePointManager]::SecurityProtocol = $protocol
        if ($updating -and [IO.Directory]::Exists($previous) -and ![IO.Directory]::Exists($directory)) {
            [IO.Directory]::Move($previous, $directory)
        }
        Remove-Item -LiteralPath $temp -Recurse -Force
    }
}
