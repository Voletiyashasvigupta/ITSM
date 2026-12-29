$envFile = Join-Path $PSScriptRoot '.env'
Get-Content -LiteralPath $envFile | ForEach-Object {
    if ($_ -match '^\s*([^#=\s]+)\s*=\s*(.*)\s*$') {
        $value = $matches[2].Trim()
        if ($value.Length -ge 2 -and $value.StartsWith([string][char]34) -and $value.EndsWith([string][char]34)) {
            $value = $value.Substring(1, $value.Length - 2)
            $value = [regex]::Replace($value, '\\(["\\])', '$1')
        }
        [Environment]::SetEnvironmentVariable($matches[1], $value, 'Process')
    }
}
Start-Process -FilePath 'java' -ArgumentList '-jar', (Join-Path $PSScriptRoot 'servicenow-integration\target\servicenow-integration-0.1.0-SNAPSHOT.jar') -WorkingDirectory (Join-Path $PSScriptRoot 'servicenow-integration') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'integration-local.stdout.log') -RedirectStandardError (Join-Path $PSScriptRoot 'integration-local.stderr.log')

