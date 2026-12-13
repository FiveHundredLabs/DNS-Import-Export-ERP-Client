param(
  [Parameter(Mandatory)][ValidatePattern('^[a-p]{32}$')][string]$ChromeId,
  [Parameter(Mandatory)][ValidatePattern('^[a-p]{32}$')][string]$EdgeId
)
$ErrorActionPreference = 'Stop'
$target = Join-Path $env:ProgramFiles 'DNS ERP\Barcode Print'
$source = Join-Path $PSScriptRoot 'out'
if (!(Test-Path (Join-Path $source 'DnsBarcodePrint.exe'))) { throw 'Publish the print host before installing.' }
New-Item -ItemType Directory -Force $target | Out-Null
Copy-Item "$source\*" -Destination $target -Force
$manifest = Join-Path $target 'native-host.json'
@{
  name = 'io.dns500.barcode'
  description = 'DNS ERP barcode printer'
  path = Join-Path $target 'DnsBarcodePrint.exe'
  type = 'stdio'
  allowed_origins = @(@($ChromeId, $EdgeId) | Sort-Object -Unique | ForEach-Object { "chrome-extension://$_/" })
} | ConvertTo-Json | Set-Content -Encoding ASCII $manifest
foreach ($browser in 'Google\Chrome','Microsoft\Edge') {
  $key = "HKLM:\Software\$browser\NativeMessagingHosts\io.dns500.barcode"
  New-Item -Path $key -Force | Out-Null
  Set-Item -Path $key -Value $manifest
}
