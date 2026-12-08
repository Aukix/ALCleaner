<#
  Lataa Node.js:n uusimman LTS-version kannettavana zip-pakettina nodejs.org:sta,
  tarkistaa sen SHA-256-summan ja purkaa sen kansioon -Dest (esim. .tools\node).

  Node.js:ää ei asenneta järjestelmään eikä järjestelmänvalvojan oikeuksia tarvita:
  sitä käytetään vain ALCleanerin rakentamiseen. Kansion voi poistaa asennuksen jälkeen.
#>
param(
  [Parameter(Mandatory = $true)][string]$Dest
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$platform = switch ($arch) {
  'AMD64' { 'win-x64' }
  'ARM64' { 'win-arm64' }
  default { throw "Prosessoriarkkitehtuuria $arch ei tueta." }
}

Write-Host "        Haetaan Node.js:n versiotiedot (nodejs.org)..."
$index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing
# Uusin LTS-versio, josta on olemassa zip-paketti tälle arkkitehtuurille.
$release = $index | Where-Object { $_.lts -and ($_.files -contains "$platform-zip") } | Select-Object -First 1
if (-not $release) { throw 'Sopivaa Node.js LTS -versiota ei löytynyt.' }

$version = $release.version
$name = "node-$version-$platform"
$baseUrl = "https://nodejs.org/dist/$version"
$zip = Join-Path $env:TEMP "$name.zip"

Write-Host "        Ladataan Node.js $version ($platform), noin 35 Mt..."
Invoke-WebRequest -Uri "$baseUrl/$name.zip" -OutFile $zip -UseBasicParsing

# Tarkistetaan, että paketti on aito: verrataan nodejs.org:n julkaisemaan SHA-256-summaan.
$sums = Invoke-RestMethod -Uri "$baseUrl/SHASUMS256.txt" -UseBasicParsing
$line = ($sums -split "`n") | Where-Object { $_ -match "^\s*([0-9a-f]{64})\s+$([regex]::Escape("$name.zip"))\s*$" } | Select-Object -First 1
if (-not $line) { Remove-Item $zip -Force; throw 'Tarkistussummaa ei löytynyt.' }
$expected = ($line.Trim() -split '\s+')[0].ToLower()
$actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $expected) {
  Remove-Item $zip -Force
  throw "Ladatun tiedoston tarkistussumma ei täsmää (odotettu $expected, saatu $actual)."
}
Write-Host '        Tarkistussumma OK.'

$parent = Split-Path -Parent $Dest
New-Item -ItemType Directory -Force -Path $parent | Out-Null
$unpacked = Join-Path $parent $name
if (Test-Path $unpacked) { Remove-Item $unpacked -Recurse -Force }
if (Test-Path $Dest) { Remove-Item $Dest -Recurse -Force }

Write-Host '        Puretaan...'
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
if (Test-Path $tar) {
  & $tar -xf $zip -C $parent
  if ($LASTEXITCODE -ne 0) { throw 'Purkaminen epäonnistui.' }
} else {
  Expand-Archive -LiteralPath $zip -DestinationPath $parent -Force
}
Rename-Item -LiteralPath $unpacked -NewName (Split-Path -Leaf $Dest)
Remove-Item $zip -Force

if (-not (Test-Path (Join-Path $Dest 'node.exe'))) { throw 'node.exe puuttuu puretusta paketista.' }
Write-Host "        Node.js $version on valmis."
