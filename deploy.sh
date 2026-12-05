#!/usr/bin/env bash
set -euo pipefail

# Judge Kaya — One-Command Google Cloud Run Deployment
# Prerequisites:
#   1. gcloud auth login
#   2. gcloud config set project YOUR_PROJECT_ID
#   3. Create secret once:
#        printf "%s" "YOUR_GEMINI_API_KEY" | gcloud secrets create gemini-api-key --data-file=-

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"
REGION="${GCP_REGION:-asia-southeast1}"
SERVICE_NAME="${CLOUD_RUN_SERVICE:-judge-kaya}"
SECRET_NAME="${GEMINI_SECRET_NAME:-gemini-api-key}"

if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "(unset)" ]]; then
  echo "Error: Set a GCP project first with: gcloud config set project YOUR_PROJECT_ID"
  exit 1
fi

echo "Enabling required GCP APIs on project ${PROJECT_ID}..."
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com

PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

echo "Granting Cloud Run runtime service account (${RUNTIME_SA}) access to secret ${SECRET_NAME}..."
gcloud secrets add-iam-policy-binding "${SECRET_NAME}" \
  --member="serviceAccount:${RUNTIME_SA}" \
  --role="roles/secretmanager.secretAccessor" \
  --quiet

echo "Deploying ${SERVICE_NAME} to Cloud Run (${REGION})..."
gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --region "${REGION}" \
  --allow-unauthenticated \
  --memory 1Gi \
  --timeout 120 \
  --set-secrets="GEMINI_API_KEY=${SECRET_NAME}:latest"

echo "Done! Your Judge Kaya Cloud Run URL is printed above."
