$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'Enter the exact Gmail address signed in on the Google App Passwords page.'
$address = (Read-Host 'Sending Gmail address').Trim()
if ($address -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') {
  Write-Host 'Enter a valid Gmail address and run the setup again.'
  exit 1
}
$securePassword = Read-Host 'Enter the 16-character Google app password (typing is hidden)' -AsSecureString
$password = ([System.Net.NetworkCredential]::new('', $securePassword).Password -replace '\s', '')
if ($password.Length -ne 16) {
  Write-Host 'The app password must contain 16 characters, not counting spaces. Run the setup again.'
  exit 1
}
$env:QUEUE_EMAIL_USER = $address
$env:QUEUE_EMAIL_APP_PASSWORD = $password
Remove-Variable password
Write-Host "Checking Gmail sign-in for $address..."
node .\verify-gmail.js
if ($LASTEXITCODE -ne 0) {
  Write-Host 'The queue server was not started. No email was sent. Run the setup again after checking the Google account and app password.'
  exit 1
}
$credential = [System.Management.Automation.PSCredential]::new($address, $securePassword)
$credential | Export-Clixml -LiteralPath (Join-Path $PSScriptRoot '.gmail-credentials.xml')
Remove-Variable securePassword, credential
Write-Host 'Gmail settings saved securely for this Windows user on this computer.'
Write-Host 'Starting the registrar queue system...'
npm run dev
