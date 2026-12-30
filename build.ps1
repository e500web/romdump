# Builds the site into docs/.
$ErrorActionPreference = 'Stop'
$out = Join-Path $env:TEMP 'romdump_web_publish'
# GitHub Pages does not serve the precompressed .br/.gz files, so they are not made.
dotnet publish (Join-Path $PSScriptRoot 'src/RomDumpWeb.csproj') -c Release -o $out -p:CompressionEnabled=false
if ($LASTEXITCODE -ne 0) { throw 'publish failed' }
$docs = Join-Path $PSScriptRoot 'docs'
if (Test-Path $docs) { Remove-Item -Recurse -Force $docs }
Copy-Item -Recurse (Join-Path $out 'wwwroot') $docs
New-Item -ItemType File (Join-Path $docs '.nojekyll') | Out-Null
Remove-Item -Recurse -Force $out
