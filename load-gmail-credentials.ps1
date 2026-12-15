$ErrorActionPreference = 'Stop'
$file = Join-Path $PSScriptRoot '.gmail-credentials.xml'
$credential = Import-Clixml -LiteralPath $file
if ($credential -isnot [System.Management.Automation.PSCredential]) { throw 'Invalid saved Gmail credentials.' }
$plain = $credential.GetNetworkCredential().Password
@{ user = $credential.UserName; password = $plain } | ConvertTo-Json -Compress
