# Daftarkan auto-grab event lokal ke Windows Task Scheduler (cek tiap 1 jam).
# Jalankan sekali saja:
#   powershell -ExecutionPolicy Bypass -File .\install_auto_grab_task.ps1
# Berhenti / hapus tugasnya:
#   schtasks /Delete /TN "SDGundamTier AutoGrabEvents" /F

$ErrorActionPreference = "Stop"
$dir = $PSScriptRoot
$script = Join-Path $dir "auto_grab_events.py"
$py = (Get-Command python).Source
if (-not $py) { throw "python tidak ditemukan di PATH" }

$action = "$py" + ' "' + $script + '"'
schtasks /Create /TN "SDGundamTier AutoGrabEvents" /TR $action /SC HOURLY /MO 1 /F
Write-Host "Tugas 'SDGundamTier AutoGrabEvents' terdaftar: cek event baru tiap 1 jam -> data\events.json"
Write-Host "Log: $dir\auto_grab.log"
