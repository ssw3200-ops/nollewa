# GGomo upload key setup. Run only on a trusted personal Windows computer.
param(
 [string]$KeyFile = (Join-Path $env:USERPROFILE ".ggomo\ggomo-upload.p12"),
 [string]$Alias = "upload",
 [int]$VersionCode = 1,
 [string]$VersionName = "1.0.0",
 [switch]$Build
)
$ErrorActionPreference = "Stop"
$repo = "ssw3200-ops/nollewa"
$gh = (Get-Command gh -ErrorAction Stop).Source
$keytool = (Get-Command keytool -ErrorAction Stop).Source
& $gh auth status
if ($LASTEXITCODE -ne 0) { throw "Sign in to GitHub CLI using gh auth login first." }
$json = & $gh secret list --repo $repo --json name
if ($LASTEXITCODE -ne 0) { throw "Cannot inspect repository secret names. Check your repository permission." }
$names = @("ANDROID_KEYSTORE_BASE64","ANDROID_KEYSTORE_PASSWORD","ANDROID_KEY_ALIAS")
$existing = @($json | ConvertFrom-Json | ForEach-Object { $_.name })
if (@($existing | Where-Object { $names -contains $_ }).Count -gt 0) {
 throw "One or more signing secrets already exist. Do not overwrite them; verify the existing upload key."
}
$KeyFile = [IO.Path]::GetFullPath($KeyFile)
if (-not (Test-Path -LiteralPath $KeyFile)) {
 if ((Read-Host "If you have never created an upload key for GGomo, type NEW; otherwise cancel and pass your existing -KeyFile") -ne "NEW") { throw "Cancelled. Reuse the existing upload key." }
 New-Item -ItemType Directory -Force -Path (Split-Path -Parent $KeyFile) | Out-Null
 & $keytool -genkeypair -keystore $KeyFile -storetype PKCS12 -keyalg RSA -keysize 2048 -validity 10000 -alias $Alias -dname "CN=GGomo Upload"
 if ($LASTEXITCODE -ne 0) { throw "Key creation failed." }
}
function Set-Secret([string]$Name,[string]$Value) {
 $psi = New-Object System.Diagnostics.ProcessStartInfo
 $psi.FileName = $gh
 $psi.Arguments = "secret set $Name --repo $repo"
 $psi.UseShellExecute = $false
 $psi.RedirectStandardInput = $true
 $proc = [System.Diagnostics.Process]::Start($psi)
 try {
  $proc.StandardInput.Write($Value)
  $proc.StandardInput.Close()
  $proc.WaitForExit()
  if ($proc.ExitCode -ne 0) { throw "Failed to register $Name; review partially configured secrets before retrying." }
 } finally { $proc.Dispose() }
}
$secure = Read-Host "Enter the keystore password (not displayed)" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
 $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
 $env:GGOMO_UPLOAD_PASSWORD = $plain
 & $keytool -list -keystore $KeyFile -alias $Alias -storepass:env GGOMO_UPLOAD_PASSWORD | Out-Null
 if ($LASTEXITCODE -ne 0) { throw "Invalid password or alias." }
 Set-Secret "ANDROID_KEYSTORE_BASE64" ([Convert]::ToBase64String([IO.File]::ReadAllBytes($KeyFile)))
 Set-Secret "ANDROID_KEYSTORE_PASSWORD" $plain
 Set-Secret "ANDROID_KEY_ALIAS" $Alias
} finally {
 Remove-Item Env:GGOMO_UPLOAD_PASSWORD -ErrorAction SilentlyContinue
 [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
 $plain = $null
 $secure.Dispose()
}
Write-Host "Signing configuration registered. Back up the keystore and password privately. Do not send them in chat."
Write-Host "Local keystore: $KeyFile"
if ($Build) {
 & $gh workflow run android.yml --repo $repo --ref main -f "version_code=$VersionCode" -f "version_name=$VersionName"
 if ($LASTEXITCODE -ne 0) { throw "Signing secrets registered, but workflow dispatch failed. Run Android AAB manually." }
}
