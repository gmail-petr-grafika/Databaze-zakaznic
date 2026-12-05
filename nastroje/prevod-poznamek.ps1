# Prevod poznamek ze Samsung Notes (Word soubory) na soubor pro aplikaci.
# Spusteni:  powershell -File nastroje\prevod-poznamek.ps1
# Vstup:  data\*.docx  (nazev = jmeno zakaznice _ datum _ cas)
# Vystup: data\zakaznice.json  (nacte se v aplikaci tlacitkem "Nacist ze souboru")

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dataDir = Join-Path $PSScriptRoot '..\data'

# Precte odstavce (radky) z Word souboru
function Read-DocxLines($path) {
  $zip = [System.IO.Compression.ZipFile]::OpenRead($path)
  try {
    $reader = New-Object System.IO.StreamReader($zip.GetEntry('word/document.xml').Open(), [Text.Encoding]::UTF8)
    $xml = $reader.ReadToEnd(); $reader.Close()
  } finally { $zip.Dispose() }
  foreach ($p in [regex]::Matches($xml, '<w:p[ >].*?</w:p>')) {
    $parts = [regex]::Matches($p.Value, '<w:t[^>]*>(.*?)</w:t>') | ForEach-Object { $_.Groups[1].Value }
    [System.Net.WebUtility]::HtmlDecode(($parts -join ''))
  }
}

# Seskupi soubory podle jmena; u stejne zakaznice vezme nejnovejsi export
$files = Get-ChildItem $dataDir -Filter *.docx | Where-Object { $_.BaseName -match '^(.*)_(\d{6})_(\d{6})$' } |
  ForEach-Object {
    $null = $_.BaseName -match '^(.*)_(\d{6})_(\d{6})$'
    [pscustomobject]@{ File = $_; Title = $Matches[1]; Stamp = $Matches[2] + $Matches[3] }
  }
$latest = $files | Group-Object { ($_.Title -replace '\s+', ' ').Trim().ToLower() } |
  ForEach-Object { $_.Group | Sort-Object Stamp -Descending | Select-Object -First 1 }

$customers = @()
foreach ($item in $latest) {
  # Jmeno z nazvu souboru; 9mistne cislo v nazvu = telefon
  $title = ($item.Title -replace '\s+', ' ').Trim()
  $phone = ''
  if ($title -match '(\+?\d[\d ]{7,}\d)') {
    $phone = $Matches[1].Trim()
    $title = ($title.Replace($Matches[1], '') -replace '\s+', ' ').Trim()
  }

  # Kazdy radek = jedna navsteva; radek odsazeny 3+ mezerami patri k predchozimu
  $orders = New-Object System.Collections.ArrayList
  foreach ($line in (Read-DocxLines $item.File.FullName)) {
    if ($line.Trim() -eq '') { continue }
    if ($line -match '^\s{3,}' -and $orders.Count -gt 0) {
      $orders[$orders.Count - 1].text += ' ' + $line.Trim()
    } else {
      [void]$orders.Add(@{ id = [guid]::NewGuid().ToString('N').Substring(0, 12); date = $null; old = $true; text = $line.Trim() })
    }
  }

  # Datum posledni upravy poznamky z nazvu souboru (RRMMDD -> 20RR-MM-DD)
  $s = $item.Stamp
  $noteDate = '20{0}-{1}-{2}' -f $s.Substring(0, 2), $s.Substring(2, 2), $s.Substring(4, 2)

  $customers += @{
    id = [guid]::NewGuid().ToString('N').Substring(0, 12)
    name = $title
    phone = $phone
    noteDate = $noteDate
    orders = [object[]]$orders.ToArray()
  }
}

# Soubor jen s daty – doplni datum k zakaznicim uz nactenym v telefonu (nic neprepise)
$dates = [ordered]@{}
foreach ($c in $customers) { $dates[$c.name] = $c.noteDate }
$fill = ConvertTo-Json -InputObject ([ordered]@{ type = 'doplneni-dat'; dates = $dates }) -Depth 3
$fillOut = Join-Path $dataDir 'doplneni-dat.json'
[IO.File]::WriteAllText($fillOut, $fill, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "Ulozeno: $fillOut"

$json = ConvertTo-Json -InputObject ([object[]]$customers) -Depth 5
$out = Join-Path $dataDir 'zakaznice.json'
[IO.File]::WriteAllText($out, $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Output ("Zakaznic: {0}, zapisu celkem: {1}, s telefonem: {2}" -f $customers.Count,
  ($customers | ForEach-Object { $_.orders.Count } | Measure-Object -Sum).Sum,
  ($customers | Where-Object { $_.phone }).Count)
Write-Output "Ulozeno: $out"
