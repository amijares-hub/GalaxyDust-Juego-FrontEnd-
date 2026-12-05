# Script automatizado para validar binarios, sincronizar firma OTA en latest.json y publicar GitHub Release v1.1.5
$ErrorActionPreference = "Stop"

$version = "1.1.5"
$tag = "v1.1.5"
$repo = "amijares-hub/GalaxyDust-Juego-FrontEnd-"
$title = "Galaxy Dust Online v1.1.5"
$notes = "Release oficial v1.1.5 de Galaxy Dust Online: sistema completo de Minería Orbital AAA, integración guiada con GD Tutorial (estrella temporal en servidor), sistema de Cero Egress Redundante con caché persistente en disco y blindaje anti-exploit multiplataforma (Windows y Android)."

$exeAsset = "src-tauri\target\release\bundle\nsis\GalaxyDust_${version}_x64-setup.exe"
$sigAsset = "src-tauri\target\release\bundle\nsis\GalaxyDust_${version}_x64-setup.exe.sig"
$apkAsset = "GalaxyDust_${version}.apk"
$latestJsonPath = "latest.json"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  GalaxyDust Release Publisher - $tag ($repo)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Verificar GitHub CLI (gh) y sesión autenticada
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Write-Error "No se encontró GitHub CLI ('gh') en el PATH. Instálalo desde https://cli.github.com/ y vuelve a intentar."
    exit 1
}

Write-Host "Verificando sesión en GitHub CLI..." -ForegroundColor Cyan
gh auth status 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Error "No hay sesión activa en GitHub CLI. Ejecuta 'gh auth login' en tu terminal y vuelve a intentarlo."
    exit 1
}

$missingErrors = @()

# 2. Verificar instalador Windows (.exe)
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

# 3. Verificar APK Android (.apk) en la raíz
if (-not (Test-Path $apkAsset)) {
    $altApk = Get-ChildItem -Path "." -Filter "*${version}*.apk" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($altApk) {
        $apkAsset = $altApk.Name
    } else {
        $missingErrors += "Falta APK Android en la raíz: $apkAsset (compila con 'npm run tauri android build' y copia/firma el APK resultante a '$apkAsset')."
    }
}

# 4. Verificar manifiesto latest.json
if (-not (Test-Path $latestJsonPath)) {
    $missingErrors += "Falta manifiesto OTA en la raíz: $latestJsonPath."
}

if ($missingErrors.Count -gt 0) {
    Write-Host ""
    Write-Host "NO SE PUEDE PUBLICAR EL RELEASE $tag — FALTAN ARCHIVOS REQUERIDOS:" -ForegroundColor Red
    foreach ($err in $missingErrors) {
        Write-Host "  [X] $err" -ForegroundColor Yellow
    }
    exit 1
}

# 5. Verificar firma .sig e inyectarla en latest.json
$hasSig = Test-Path $sigAsset
$sigContent = ""
if ($hasSig) {
    $sigContent = (Get-Content -Path $sigAsset -Raw -Encoding UTF8).Trim()
    if ([string]::IsNullOrWhiteSpace($sigContent)) {
        Write-Warning "El archivo de firma existe pero está vacío: $sigAsset"
        $hasSig = $false
    }
} else {
    Write-Warning "No se encontró el archivo de firma OTA: $sigAsset"
    Write-Host "  -> Sin .sig, el auto-updater de Tauri Desktop no podrá verificar el binario automáticamente." -ForegroundColor Yellow
    Write-Host "  -> Asegúrate de compilar con TAURI_SIGNING_PRIVATE_KEY (keys\updater.key)." -ForegroundColor Yellow
}

# Actualizar version, pub_date UTC, URLs y signature en latest.json (UTF-8 sin BOM)
$utcNow = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$exeUrl = "https://github.com/$repo/releases/download/$tag/GalaxyDust_${version}_x64-setup.exe"
$apkUrl = "https://github.com/$repo/releases/download/$tag/GalaxyDust_${version}.apk"

$manifest = Get-Content -Path $latestJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
$manifest.version = $version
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

Write-Host ""
Write-Host "Assets validados para distribución:" -ForegroundColor Cyan
Write-Host "  -> Windows   : $exeAsset" -ForegroundColor Gray
if ($hasSig) {
    Write-Host "  -> Signature : $sigAsset (inyectada en windows-x86_64 y x86_64-pc-windows-msvc)" -ForegroundColor Green
} else {
    Write-Host "  -> Signature : [NO ENCONTRADA]" -ForegroundColor Yellow
}
Write-Host "  -> Android   : $apkAsset" -ForegroundColor Gray
Write-Host "  -> Updater   : $latestJsonPath (version=$version, pub_date=$utcNow)" -ForegroundColor Gray

# 6. Verificar si ya existe el release en GitHub
gh release view $tag --repo $repo 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Error "El release $tag ya existe en $repo. Si deseas reemplazarlo, elimínalo primero o sube assets con 'gh release upload $tag ... --clobber'."
    exit 1
}

$assetsToUpload = @($exeAsset, $apkAsset, $latestJsonPath)
if ($hasSig) {
    $assetsToUpload += $sigAsset
}

Write-Host ""
Write-Host "Publicando release $tag en GitHub..." -ForegroundColor Green
gh release create $tag $assetsToUpload --repo $repo --title $title --notes $notes

if ($LASTEXITCODE -eq 0) {
    Write-Host "¡Release $tag publicado con éxito en GitHub Releases!" -ForegroundColor Green
} else {
    Write-Error "Ocurrió un error al publicar el release $tag. Si es un fallo de permisos o sesión, ejecuta 'gh auth login' y reintenta."
    exit 1
}
