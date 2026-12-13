param(
  [Parameter(Mandatory)][ValidatePattern('^[a-p]{32}$')][string]$ChromeId,
  [Parameter(Mandatory)][ValidatePattern('^[a-p]{32}$')][string]$EdgeId
)
$ErrorActionPreference = 'Stop'
$target = Join-Path $env:LOCALAPPDATA 'DNS ERP Barcode Printing'
$source = Join-Path $PSScriptRoot 'out'
if (!(Test-Path (Join-Path $source 'DnsBarcodePrint.exe'))) { throw 'Publish the print host before installing.' }
New-Item -ItemType Directory -Force $target | Out-Null
foreach ($file in 'DnsBarcodePrint.exe','DnsBarcodePrint.dll','DnsBarcodePrint.deps.json','DnsBarcodePrint.runtimeconfig.json') {
  $filePath = Join-Path $source $file
  if (!(Test-Path $filePath)) { throw "Published helper dependency is missing: $file" }
  Copy-Item $filePath -Destination $target -Force
}
$extensionTarget = Join-Path $target 'extension'
New-Item -ItemType Directory -Force $extensionTarget | Out-Null
foreach ($file in 'manifest.json','worker.js') {
  $filePath = Join-Path (Join-Path $PSScriptRoot 'extension') $file
  if (!(Test-Path $filePath)) { throw "Browser extension file is missing: $file" }
  Copy-Item $filePath -Destination $extensionTarget -Force
}
$manifest = Join-Path $target 'native-host.json'
@{
  name = 'io.dns500.barcode'
  description = 'DNS ERP barcode printer'
  path = Join-Path $target 'DnsBarcodePrint.exe'
  type = 'stdio'
  allowed_origins = @(@($ChromeId, $EdgeId) | Sort-Object -Unique | ForEach-Object { "chrome-extension://$_/" })
} | ConvertTo-Json | Set-Content -Encoding ASCII $manifest
foreach ($browser in 'Google\Chrome','Microsoft\Edge') {
  $key = "HKCU:\Software\$browser\NativeMessagingHosts\io.dns500.barcode"
  New-Item -Path $key -Force | Out-Null
  Set-Item -Path $key -Value $manifest
}
$profileKey = 'HKCU:\Software\DNS ERP\BarcodeProfile'
New-Item -Path $profileKey -Force | Out-Null
New-ItemProperty -Path $profileKey -Name 'Schema' -Value 1 -PropertyType DWord -Force | Out-Null
