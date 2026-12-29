[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Auth', 'Incident', 'Problem', 'Change', 'ServiceNowIntegration', 'Catalog', 'Request', 'Gateway')]
    [string] $Service,
    [switch] $ValidateOnly,
    [string] $EnvFilePath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function ConvertFrom-NorthstarEnvLine {
    param([Parameter(Mandatory = $true)][string] $Line, [int] $LineNumber)

    if ($Line -match '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') {
        $key = $Matches[1]
        $raw = $Matches[2].Trim()
        if ($raw.Length -eq 0) { return [pscustomobject]@{ Key = $key; Value = '' } }

        $quote = $raw[0]
        if ($quote -eq '"' -or $quote -eq "'") {
            $builder = [System.Text.StringBuilder]::new()
            $closedAt = -1
            $i = 1
            while ($i -lt $raw.Length) {
                $char = $raw[$i]
                if ($quote -eq '"' -and $char -eq '\' -and ($i + 1) -lt $raw.Length) {
                    $next = $raw[$i + 1]
                    if ($next -eq '"' -or $next -eq '\') {
                        [void]$builder.Append($next)
                    } elseif ($next -eq 'n') {
                        [void]$builder.Append("`n")
                    } elseif ($next -eq 'r') {
                        [void]$builder.Append("`r")
                    } elseif ($next -eq 't') {
                        [void]$builder.Append("`t")
                    } else {
                        [void]$builder.Append('\').Append($next)
                    }
                    $i += 2
                    continue
                }
                if ($quote -eq "'" -and $char -eq "'" -and ($i + 1) -lt $raw.Length -and $raw[$i + 1] -eq "'") {
                    [void]$builder.Append("'")
                    $i += 2
                    continue
                }
                if ($char -eq $quote) { $closedAt = $i; break }
                [void]$builder.Append($char)
                $i++
            }
            if ($closedAt -lt 0 -or $raw.Substring($closedAt + 1) -notmatch '^\s*(?:#.*)?$') {
                throw "Invalid quoted .env value at line $LineNumber (value redacted)."
            }
            return [pscustomobject]@{ Key = $key; Value = $builder.ToString() }
        }

        # An unquoted # begins a comment only when preceded by whitespace.
        $value = [regex]::Replace($raw, '\s+#.*$', '').TrimEnd()
        return [pscustomobject]@{ Key = $key; Value = $value }
    }

    if ($Line -match '^\s*(?:#.*)?$') { return $null }
    throw "Invalid .env syntax at line $LineNumber (content redacted)."
}

function Import-NorthstarEnvironment {
    param([Parameter(Mandatory = $true)][string] $Path)

    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw 'The required backend/.env file was not found.'
    }
    $loaded = 0
    $lineNumber = 0
    foreach ($line in [System.IO.File]::ReadLines((Resolve-Path -LiteralPath $Path).Path)) {
        $lineNumber++
        $entry = ConvertFrom-NorthstarEnvLine -Line $line -LineNumber $lineNumber
        if ($null -ne $entry) {
            [Environment]::SetEnvironmentVariable($entry.Key, $entry.Value, 'Process')
            $loaded++
        }
    }
    return $loaded
}

$ports = @{
    Auth = 8088
    Incident = 8087
    Problem = 8089
    Change = 8091
    ServiceNowIntegration = 18089
    Catalog = 8081
    Request = 8082
    Gateway = 7777
}
$modules = @{
    Auth = 'auth-service'
    Incident = 'incident-service'
    Problem = 'problem-service'
    Change = 'change-service'
    ServiceNowIntegration = 'servicenow-integration'
    Catalog = 'catalog-service'
    Request = 'request-service'
    Gateway = 'api-gateway'
}

$backendRoot = $PSScriptRoot
$envPath = if ($EnvFilePath) { $EnvFilePath } else { Join-Path $backendRoot '.env' }
$loadedCount = Import-NorthstarEnvironment -Path $envPath
if ($ValidateOnly) {
    Write-Host "Validated and loaded $loadedCount environment entries (values suppressed)."
    exit 0
}
foreach ($required in @('MYSQL_USER', 'MYSQL_PASSWORD', 'JWT_SIGNING_SECRET')) {
    if ([string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($required, 'Process'))) {
        throw "Required environment variable $required is missing or empty in backend/.env."
    }
}

# These values match the existing native service layout; no credentials are supplied here.
$env:PORT = [string]$ports[$Service]
$env:EUREKA_URL = 'http://127.0.0.1:8761/eureka/'
$env:SERVICENOW_INTEGRATION_URL = 'http://127.0.0.1:18089/integration'

$pom = Join-Path (Join-Path $backendRoot $modules[$Service]) 'pom.xml'
if (-not (Test-Path -LiteralPath $pom -PathType Leaf)) { throw 'Selected service Maven pom was not found.' }
Set-Location -LiteralPath $backendRoot
Write-Host "Starting $Service in this foreground terminal (port $($ports[$Service]); loaded $loadedCount .env entries). Press Ctrl+C here to stop it."
& mvn -f $pom spring-boot:run
exit $LASTEXITCODE
