# Script automatizado para validar binarios, sincronizar firma OTA en latest.json y publicar GitHub Release v1.1.7 (1_1_7)
$ErrorActionPreference = "Stop"

$version = "1.1.7"
$tag = "v1.1.7"
$releaseLabel = "1_1_7"
$repo = "amijares-hub/GalaxyDust-Juego-FrontEnd-"
$title = "Galaxy Dust Online v1.1.7"
$notes = "Release oficial v1.1.7 ($releaseLabel) de Galaxy Dust Online: gating de Licencia de Flota (ID #7), creacion de flotas prearmadas con quema de licencia, rediseno completo de tarjetas FLEETS en Inventario, ajustes de UI movil horizontal y mejoras de estabilidad multiplataforma (Windows y Android)."

$exeAsset = "src-tauri\target\release\bundle\nsis\GalaxyDust_${version}_x64-setup.exe"
$sigAsset = "src-tauri\target\release\bundle\nsis\GalaxyDust_${version}_x64-setup.exe.sig"
$apkAsset = "GalaxyDust_${version}.apk"
$idsigAsset = "GalaxyDust_${version}.apk.idsig"
$latestJsonPath = "latest.json"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  GalaxyDust Release Publisher - $tag [$releaseLabel] ($repo)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Write-Error "No se encontro GitHub CLI ('gh') en el PATH. Instalalo desde https://cli.github.com/ y vuelve a intentar."
    exit 1
}

Write-Host "Verificando sesion en GitHub CLI..." -ForegroundColor Cyan
gh auth status 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Error "No hay sesion activa en GitHub CLI. Ejecuta 'gh auth login' en tu terminal y vuelve a intentarlo."
    exit 1
}

$missingErrors = @()

if (-not (Test-Path $exeAsset)) {
    $altExe = Get-ChildItem -Path "src-tauri\target\release\bundle\nsis" -Filter "*${version}*.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($altExe) {
        $exeAsset = $altExe.FullName
        $sigCandidate = "${exeAsset}.sig"
        if (Test-Path $sigCandidate) { $sigAsset = $sigCandidate }
    } else {
        $missingErrors += "Falta instalador Windows: $exeAsset (compila con 'npm run tauri build' configurando TAURI_SIGNING_PRIVATE_KEY)."
    }
}

if (-not (Test-Path $apkAsset)) {
    $altApk = Get-ChildItem -Path "." -Filter "*${version}*.apk" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($altApk) {
        $apkAsset = $altApk.Name
    } else {
        $missingErrors += "Falta APK Android en la raíz: $apkAsset (compila con 'npm run tauri android build' y firma el APK resultante hacia '$apkAsset')."
    }
}

if (-not (Test-Path $latestJsonPath)) {
    $missingErrors += "Falta manifiesto OTA en la raíz: $latestJsonPath."
}

if ($missingErrors.Count -gt 0) {
    Write-Host ""
    Write-Host "NO SE PUEDE PUBLICAR EL RELEASE $tag - FALTAN ARCHIVOS REQUERIDOS:" -ForegroundColor Red
    foreach ($err in $missingErrors) {
        Write-Host "  [X] $err" -ForegroundColor Yellow
    }
    exit 1
}

$hasSig = Test-Path $sigAsset
$sigContent = ""
if ($hasSig) {
    $sigContent = (Get-Content -Path $sigAsset -Raw -Encoding UTF8).Trim()
    if ([string]::IsNullOrWhiteSpace($sigContent)) {
        Write-Warning "El archivo de firma existe pero esta vacio: $sigAsset"
        $hasSig = $false
    }
} else {
    Write-Warning "No se encontro el archivo de firma OTA: $sigAsset"
}

$utcNow = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$exeUrl = "https://github.com/$repo/releases/download/$tag/GalaxyDust_${version}_x64-setup.exe"
$apkUrl = "https://github.com/$repo/releases/download/$tag/GalaxyDust_${version}.apk"

$manifest = Get-Content -Path $latestJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
$manifest.version = $version
$manifest.notes = $notes
$manifest.pub_date = $utcNow

if (-not $manifest.platforms) {
    $manifest | Add-Member -MemberType NoteProperty -Name "platforms" -Value ([PSCustomObject]@{})
}

foreach ($winKey in @("windows-x86_64", "x86_64-pc-windows-msvc")) {
    if (-not $manifest.platforms.$winKey) {
        $manifest.platforms | Add-Member -MemberType NoteProperty -Name $winKey -Value ([PSCustomObject]@{
            signature = ""
            url       = $exeUrl
        })
    }
    $manifest.platforms.$winKey.url = $exeUrl
    if ($hasSig) {
        $manifest.platforms.$winKey.signature = $sigContent
    }
}

if (-not $manifest.platforms."android-aarch64") {
    $manifest.platforms | Add-Member -MemberType NoteProperty -Name "android-aarch64" -Value ([PSCustomObject]@{
        signature = ""
        url       = $apkUrl
    })
}
$manifest.platforms."android-aarch64".url = $apkUrl

$updatedJson = ($manifest | ConvertTo-Json -Depth 10) + "`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Resolve-Path $latestJsonPath).Path, $updatedJson, $utf8NoBom)

$assetsToUpload = @($exeAsset, $apkAsset, $latestJsonPath)
if ($hasSig) {
    $assetsToUpload += $sigAsset
}
if (Test-Path $idsigAsset) {
    $assetsToUpload += $idsigAsset
}

$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
gh release view $tag --repo $repo *> $null
$releaseExists = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = $prevEap
if ($releaseExists) {
    Write-Error "El release $tag ya existe en $repo. Si deseas reemplazarlo, eliminalo primero o sube assets con 'gh release upload $tag ... --clobber'."
    exit 1
}

Write-Host ""
Write-Host "Publicando release $tag en GitHub..." -ForegroundColor Green
gh release create $tag $assetsToUpload --repo $repo --title $title --notes $notes

if ($LASTEXITCODE -eq 0) {
    Write-Host "Release $tag publicado con exito en GitHub Releases!" -ForegroundColor Green
} else {
    Write-Error "Ocurrio un error al publicar el release $tag. Si es un fallo de permisos o sesion, ejecuta 'gh auth login' y reintenta."
    exit 1
}
