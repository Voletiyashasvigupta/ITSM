$envFile = Join-Path $PSScriptRoot '.env'
Get-Content -LiteralPath $envFile | ForEach-Object {
    if ($_ -match '^\s*([^#=\s]+)\s*=\s*(.*)\s*$') {
        [Environment]::SetEnvironmentVariable($matches[1], $matches[2].Trim().Trim([char]34), 'Process')
    }
}
Start-Process -FilePath 'java' -ArgumentList '-jar', (Join-Path $PSScriptRoot 'servicenow-integration\target\servicenow-integration-0.1.0-SNAPSHOT.jar') -WorkingDirectory (Join-Path $PSScriptRoot 'servicenow-integration') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'integration-local.stdout.log') -RedirectStandardError (Join-Path $PSScriptRoot 'integration-local.stderr.log')

