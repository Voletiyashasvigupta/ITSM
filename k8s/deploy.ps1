param(
  [switch]$BuildImages,
  [string]$Namespace = 'northstar-itsm',
  [string]$EnvFile = (Join-Path (Split-Path $PSScriptRoot -Parent) 'backend\.env')
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent

if (-not (Get-Command kubectl -ErrorAction SilentlyContinue)) {
  throw "kubectl not found on PATH."
}

kubectl cluster-info | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "No active Kubernetes cluster reachable. In Docker Desktop: Settings -> Kubernetes -> Enable Kubernetes."
}

if ($BuildImages) {
  Write-Host "Building Docker images via docker compose..."
  docker compose -f (Join-Path $repoRoot 'docker-compose.yml') build
  if ($LASTEXITCODE -ne 0) { throw "Docker Compose image build failed." }
}

if (-not (Test-Path $EnvFile)) {
  throw "Env file not found at $EnvFile. Copy k8s/secrets.example.env to backend/.env and fill ServiceNow credentials."
}

# Parse raw key=value pairs without PowerShell/Compose $ expansion
$parsed = @{
  MYSQL_ROOT_PASSWORD      = 'root'
  MYSQL_PASSWORD           = 'root'
  RABBITMQ_PASSWORD        = 'northstar'
  JWT_SIGNING_SECRET       = 'lrsOqxVRR53Tv6VUOZ4ZRW4G4mI5FlU0ODDQUvua6o-lcBbdH_2zuzTbzhg5mDik'
  BOOTSTRAP_ADMIN_PASSWORD = 'NorthstarLocal2026!'
}

Get-Content -LiteralPath $EnvFile | ForEach-Object {
  if ($_ -match '^\s*([^#=\s]+)\s*=\s*(.*)\s*$') {
    $k = $matches[1].Trim()
    $v = $matches[2].Trim()
    if (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'"))) {
      $v = $v.Substring(1, $v.Length - 2)
    }
    if ($k -like 'SERVICENOW_*') {
      $parsed[$k] = $v
    }
  }
}

foreach ($required in @('SERVICENOW_BASE_URL','SERVICENOW_CLIENT_ID','SERVICENOW_CLIENT_SECRET','SERVICENOW_TOKEN_URI','SERVICENOW_USERNAME','SERVICENOW_PASSWORD')) {
  if (-not $parsed[$required]) {
    throw "Missing required ServiceNow variable '$required' in $EnvFile"
  }
}

Write-Host "Applying Stage 1 (Namespace, ConfigMaps, Infrastructure, Eureka Registry)..."
kubectl apply -f (Join-Path $PSScriptRoot '00-namespace-config.yaml')
$literalArgs = $parsed.GetEnumerator() | ForEach-Object { "--from-literal=$($_.Key)=$($_.Value)" }
$secretYaml = kubectl create secret generic itsm-secrets -n $Namespace @literalArgs --dry-run=client -o yaml
$secretYaml | kubectl apply -f -
kubectl apply -f (Join-Path $PSScriptRoot '10-infrastructure.yaml')
kubectl apply -f (Join-Path $PSScriptRoot '20-service-registry.yaml')

kubectl rollout status statefulset/mysql -n $Namespace --timeout=300s
kubectl rollout status deployment/redis -n $Namespace --timeout=180s
kubectl rollout status deployment/rabbitmq -n $Namespace --timeout=240s
kubectl rollout status deployment/service-registry -n $Namespace --timeout=300s

Write-Host "Applying Stage 2 (Backend Microservices)..."
kubectl apply -f (Join-Path $PSScriptRoot '30-microservices.yaml')
kubectl rollout status deployment/servicenow-integration -n $Namespace --timeout=300s
kubectl rollout status deployment/auth-service -n $Namespace --timeout=300s

Write-Host "Applying Stage 3 (API Gateway, Frontend, Ingress)..."
kubectl apply -f (Join-Path $PSScriptRoot '40-gateway-frontend.yaml')
kubectl apply -f (Join-Path $PSScriptRoot '50-ingress.yaml')
kubectl rollout status deployment/api-gateway -n $Namespace --timeout=300s
kubectl rollout status deployment/frontend -n $Namespace --timeout=180s

Write-Host "`nCurrent Pods in ${Namespace}:"
kubectl get pods -n $Namespace
Write-Host "`nCurrent Services in ${Namespace}:"
kubectl get svc -n $Namespace
Write-Host "`nLocal test fallback if LoadBalancer/Ingress is not exposed on localhost:80:"
Write-Host "  kubectl port-forward -n $Namespace svc/frontend 3001:80"
