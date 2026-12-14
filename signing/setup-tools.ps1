# Downloads Microsoft.ArtifactSigning.Client (signtool /dlib) into signing/tools/packages
$ErrorActionPreference = 'Stop'
$toolsDir = Join-Path $PSScriptRoot 'tools'
New-Item -ItemType Directory -Force -Path $toolsDir | Out-Null
Set-Location $toolsDir

if (-not (Test-Path '.\nuget.exe')) {
  Invoke-WebRequest -Uri 'https://dist.nuget.org/win-x86-commandline/latest/nuget.exe' -OutFile 'nuget.exe'
}

.\nuget.exe install Microsoft.ArtifactSigning.Client -Version 1.0.151 `
  -Source https://api.nuget.org/v3/index.json `
  -OutputDirectory packages

$dlib = Get-ChildItem packages -Recurse -Filter Azure.CodeSigning.Dlib.dll |
  Where-Object { $_.FullName -match '\\x64\\' } |
  Select-Object -First 1

if (-not $dlib) {
  throw 'Azure.CodeSigning.Dlib.dll (x64) not found after NuGet install'
}

Write-Host "Installed dlib: $($dlib.FullName)"