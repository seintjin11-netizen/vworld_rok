# GeoJSON 청크 폴더를 스캔해 sea_mask_chunks.json 을 생성합니다.
# 사용: OSGeo4W Shell 또는 PATH에 ogrinfo 가 잡힌 PowerShell에서 실행
#
# 예:
#   .\scripts\build_sea_mask_chunks.ps1 -GeoJsonDir "D:\chunks_out" -OutFile "D:\workspace\vworld\src\main\resources\static\data\coast\sea_mask_chunks.json"
#
param(
    [Parameter(Mandatory = $true)]
    [string] $GeoJsonDir,
    [Parameter(Mandatory = $false)]
    [string] $UrlPrefix = "/data/coast/chunks/",
    [Parameter(Mandatory = $true)]
    [string] $OutFile
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path -LiteralPath $GeoJsonDir)) {
    throw "폴더 없음: $GeoJsonDir"
}

$ogrinfo = Get-Command ogrinfo -ErrorAction SilentlyContinue
if (-not $ogrinfo) {
    throw "ogrinfo 를 찾을 수 없습니다. OSGeo4W Shell에서 실행하거나 GDAL bin을 PATH에 추가하세요."
}

$prefix = $UrlPrefix.TrimEnd("/") + "/"
$chunks = @()

Get-ChildItem -LiteralPath $GeoJsonDir -Filter "*.geojson" -File | Sort-Object Name | ForEach-Object {
    $fp = $_.FullName
    $name = $_.BaseName
    $out = & ogrinfo -ro -so $fp 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "건너뜀 (ogrinfo 실패): $fp"
        return
    }
    $text = $out -join "`n"
    # Extent: (west, south) - (east, north)  — WGS84 GeoJSON 일반 형식
    if ($text -match 'Extent:\s*\(\s*([-\d\.]+)\s*,\s*([-\d\.]+)\s*\)\s*-\s*\(\s*([-\d\.]+)\s*,\s*([-\d\.]+)\s*\)') {
        $west = [double]$Matches[1]
        $south = [double]$Matches[2]
        $east = [double]$Matches[3]
        $north = [double]$Matches[4]
        $chunks += [ordered]@{
            id    = $name
            url   = "$prefix$name.geojson"
            west  = $west
            south = $south
            east  = $east
            north = $north
        }
        Write-Host "OK $name"
    }
    else {
        Write-Warning "Extent 파싱 실패: $fp"
    }
}

$root = [ordered]@{
    crs    = "EPSG:4326"
    chunks = $chunks
}
$json = $root | ConvertTo-Json -Depth 6
# UTF-8 (BOM 없음)
[System.IO.File]::WriteAllText($OutFile, $json, [System.Text.UTF8Encoding]::new($false))
Write-Host "완료: $OutFile (청크 $($chunks.Count)개)"
