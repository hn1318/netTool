param([Parameter(Mandatory = $true)][string]$File)

# Windows Authenticode code signing helper, called by tauri signCommand.
# Reads env WINDOWS_CERT_BASE64 (base64 of .pfx) and WINDOWS_CERT_PASSWORD.
# If not configured, it exits 0 so unsigned builds still work.
# NOTE: keep this file ASCII-only (no BOM dependency, safe for PowerShell 5.1 on any code page).

$ErrorActionPreference = 'Stop'

$cert = $env:WINDOWS_CERT_BASE64
if ([string]::IsNullOrWhiteSpace($cert)) {
  Write-Host '[sign] WINDOWS_CERT_BASE64 not set, skip code signing'
  exit 0
}

$pfx = Join-Path ([IO.Path]::GetTempPath()) ('nettool_cs_' + [guid]::NewGuid().ToString('N') + '.pfx')
try {
  [IO.File]::WriteAllBytes($pfx, [Convert]::FromBase64String($cert))

  # Locate signtool.exe: prefer newest x64 from Windows Kits, else PATH.
  $signtool = $null
  $kitRoots = @(
    (Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'),
    (Join-Path $env:ProgramFiles 'Windows Kits\10\bin')
  ) | Where-Object { $_ -and (Test-Path $_) }
  foreach ($root in $kitRoots) {
    $cand = Get-ChildItem $root -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match '\\x64\\' } | Sort-Object FullName -Descending | Select-Object -First 1
    if ($cand) { $signtool = $cand.FullName; break }
  }
  if (-not $signtool) {
    $cmd = Get-Command signtool.exe -ErrorAction SilentlyContinue
    if ($cmd) { $signtool = $cmd.Source }
  }
  if (-not $signtool) {
    Write-Warning '[sign] signtool.exe not found, skip (install Windows SDK)'
    exit 0
  }

  & $signtool sign /fd SHA256 /f $pfx /p $env:WINDOWS_CERT_PASSWORD /tr http://timestamp.digicert.com /td SHA256 $File
  if ($LASTEXITCODE -ne 0) { throw "signtool failed with exit code $LASTEXITCODE" }
  Write-Host "[sign] signed: $File"
}
finally {
  if (Test-Path $pfx) { Remove-Item $pfx -Force -ErrorAction SilentlyContinue }
}
