# Northstar ITSM — Kubernetes Deployment (`k8s/`)

This directory provides Kustomize-compatible Kubernetes manifests for all 13 containers in the Northstar ITSM platform (`northstar-itsm` namespace):

- **Config & Namespace** (`00-namespace-config.yaml`): `northstar-itsm` namespace, `itsm-shared-config` ConfigMap, `mysql-init-sql` ConfigMap (`init-db.sql`), and `frontend-nginx-conf` ConfigMap (proxies `/api/` to `http://api-gateway:8080`).
- **Infrastructure** (`10-infrastructure.yaml`): `mysql` (`StatefulSet` + `10Gi` `PVC`), `redis`, `rabbitmq`.
- **Service Registry** (`20-service-registry.yaml`): Eureka `service-registry` (`8761`).
- **Microservices** (`30-microservices.yaml`): `servicenow-integration`, `auth-service`, `catalog-service`, `incident-service`, `request-service`, `problem-service`, `change-service`.
- **Gateway & Frontend** (`40-gateway-frontend.yaml`): `api-gateway` (`8080`) and `frontend` (`LoadBalancer` on port `80`).
- **Ingress** (`50-ingress.yaml`): NGINX Ingress rules routing `/api` → `api-gateway:8080` and `/` → `frontend:80`.

## Quick Start (Docker Desktop Kubernetes)

1. Enable Kubernetes in **Docker Desktop → Settings → Kubernetes → Enable Kubernetes** (shares your local `capstone-*` images directly; `imagePullPolicy: IfNotPresent` is configured).
2. Deploy with PowerShell (reads `SERVICENOW_*` safely from `backend/.env` into `itsm-secrets`):
   ```powershell
   ./k8s/deploy.ps1
   ```
   Pass `-BuildImages` if you need to rebuild images first:
   ```powershell
   ./k8s/deploy.ps1 -BuildImages
   ```
3. Verify pods & access:
   ```powershell
   kubectl get pods -n northstar-itsm
   kubectl port-forward -n northstar-itsm svc/frontend 3001:80
   ```
   Open `http://localhost:3001/` (or `http://localhost/` if Docker Desktop's `LoadBalancer` / Ingress Controller is active).

## Remote Clusters (EKS / GKE / AKS)

1. Tag and push the 10 `capstone-*` images to your container registry.
2. Add an `images:` transformer in `kustomization.yaml` (or an overlay) pointing each `capstone-*` image to your registry URI.
3. Create `itsm-secrets` in `northstar-itsm` using `k8s/secrets.example.env` as reference and apply `kubectl apply -k k8s/`.
