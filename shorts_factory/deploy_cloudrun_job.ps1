param(
    [string]$ProjectId = "web-automations-496916",
    [string]$Region = "asia-south1",
    [string]$JobName = "shorts-factory-render-worker",
    [string]$BucketName = "shorts-factory-renders-web-automations-496916",
    [string]$ServiceAccountName = "shorts-render-worker",
    [string]$ArtifactRepo = "shorts-factory",
    [string]$ImageTag = "asia-south1-docker.pkg.dev/web-automations-496916/shorts-factory/render-worker:latest"
)

$ErrorActionPreference = "Stop"
if (Get-Variable PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
    $PSNativeCommandUseErrorActionPreference = $false
}

$Gcloud = (Get-Command gcloud.cmd).Source

& $Gcloud config set project $ProjectId

& $Gcloud services enable `
    run.googleapis.com `
    cloudbuild.googleapis.com `
    artifactregistry.googleapis.com `
    storage.googleapis.com `
    iam.googleapis.com

cmd /c "`"$Gcloud`" artifacts repositories describe $ArtifactRepo --location $Region --project $ProjectId 1>NUL 2>NUL"
if ($LASTEXITCODE -ne 0) {
    & $Gcloud artifacts repositories create $ArtifactRepo `
        --repository-format docker `
        --location $Region `
        --description "Shorts Factory render worker images" `
        --project $ProjectId
}

cmd /c "`"$Gcloud`" storage buckets describe gs://$BucketName 1>NUL 2>NUL"
if ($LASTEXITCODE -ne 0) {
    & $Gcloud storage buckets create "gs://$BucketName" `
        --project $ProjectId `
        --location $Region `
        --uniform-bucket-level-access
}

cmd /c "`"$Gcloud`" iam service-accounts describe $ServiceAccountName@$ProjectId.iam.gserviceaccount.com --project $ProjectId 1>NUL 2>NUL"
if ($LASTEXITCODE -ne 0) {
    & $Gcloud iam service-accounts create $ServiceAccountName `
        --display-name "Shorts Factory Render Worker" `
        --project $ProjectId
}

$serviceAccountEmail = "$ServiceAccountName@$ProjectId.iam.gserviceaccount.com"

& $Gcloud storage buckets add-iam-policy-binding "gs://$BucketName" `
    --member "serviceAccount:$serviceAccountEmail" `
    --role "roles/storage.objectAdmin"

& $Gcloud builds submit `
    --project $ProjectId `
    --ignore-file .dockerignore `
    --config shorts_factory/cloudbuild.render-worker.yaml `
    --substitutions "_IMAGE=$ImageTag" `
    .

$PexelsKey = ""
if (Test-Path "config.toml") {
    $configContent = Get-Content "config.toml" -Raw
    if ($configContent -match 'pexels_api_keys\s*=\s*\[\s*"([^"]+)"') {
        $PexelsKey = $Matches[1]
    }
}
if (-not $PexelsKey) {
    Write-Host "Warning: Could not find Pexels API Key in config.toml. If this is a rendering run, it might fail." -ForegroundColor Yellow
}

& $Gcloud run jobs deploy $JobName `
    --image $ImageTag `
    --region $Region `
    --service-account $serviceAccountEmail `
    --cpu 4 `
    --memory 8Gi `
    --task-timeout 3600 `
    --max-retries 0 `
    --set-env-vars "OUTPUT_BUCKET=$BucketName,LLM_PROVIDER=pollinations,SUBTITLE_PROVIDER=edge,DEFAULT_VOICE_NAME=en-US-GuyNeural-Male,YOUTUBE_CHANNEL_NAME=PLACEHOLDER_CHANNEL_NAME,YOUTUBE_CHANNEL_HANDLE=@PLACEHOLDER_HANDLE,PEXELS_API_KEY=$PexelsKey,CALLBACK_URL=https://n8n.tryam193.in/webhook/shorts-factory/render-complete,CALLBACK_SECRET=7p37SAmeR8P26ye0PWM9LcPzc_8VBgkzzrirBZk8aX8"

Write-Host "Cloud Run Job deployed: $JobName"
Write-Host "Bucket: gs://$BucketName"
Write-Host "Service account: $serviceAccountEmail"
Write-Host "Pexels API Key set: $(if ($PexelsKey) { 'Yes (from config.toml)' } else { 'No' })"
