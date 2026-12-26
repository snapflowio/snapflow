variable "IMAGE_NAMESPACE" {
  default = "snapflowio/snapflow"
}

variable "IMAGE_TAG" {
  default = "development"
}

variable "SNAPFLOW_SOURCE_REVISION" {
  default = "unknown"
}

variable "SOURCE_URL" {
  default = "https://github.com/snapflowio/snapflow"
}

variable "PUBLIC_DOMAIN" {}

variable "POSTHOG_PROJECT_KEY" {}

variable "POSTHOG_HOST" {}

variable "SANCTIONED_COUNTRIES" {}
variable "SANCTIONED_SUBDIVISIONS" {}
variable "LEGAL_ENTITY_NAME" {}
variable "LEGAL_ENTITY_FORM" {}
variable "LEGAL_ENTITY_STATE" {}
variable "LEGAL_ENTITY_ADDRESS" {}
variable "LEGAL_ENTITY_EMAIL" {}
variable "LEGAL_ENTITY_BILLING_EMAIL" {}
variable "LEGAL_ENTITY_PHONE" {}
variable "LEGAL_ENTITY_REGISTRATION" {}
variable "LEGAL_ENTITY_VAT_ID" {}
variable "LEGAL_ENTITY_UK_VAT_ID" {}
variable "LEGAL_EU_REPRESENTATIVE_NAME" {}
variable "LEGAL_EU_REPRESENTATIVE_ADDRESS" {}
variable "LEGAL_EU_REPRESENTATIVE_EMAIL" {}
variable "LEGAL_UK_REPRESENTATIVE_NAME" {}
variable "LEGAL_UK_REPRESENTATIVE_ADDRESS" {}
variable "LEGAL_UK_REPRESENTATIVE_EMAIL" {}
variable "LEGAL_DMCA_AGENT_NAME" {}
variable "LEGAL_DMCA_AGENT_ADDRESS" {}
variable "LEGAL_DMCA_AGENT_EMAIL" {}
variable "LEGAL_REMOVAL_ORDER_EMAIL" {}
variable "LEGAL_SUBPROCESSOR_RPC_PROVIDER" {}

variable "OBJECT_STORAGE_ENDPOINT" {}

variable "PLATFORM_DOMAIN" {}

variable "GEOIP_EDITION" {}

group "applications" {
  targets = ["marketing", "docs", "dashboard", "api", "snapshot-manager", "edge", "origin", "sandbox"]
}

target "_common" {
  context = "."
  platforms = ["linux/amd64"]
  no-cache-filter = ["runtime"]
  labels = {
    "org.opencontainers.image.source"   = SOURCE_URL
    "org.opencontainers.image.revision" = SNAPFLOW_SOURCE_REVISION
  }
  args = {
    SNAPFLOW_RELEASE_VERSION = IMAGE_TAG
    SNAPFLOW_SOURCE_REVISION = SNAPFLOW_SOURCE_REVISION
  }
}

target "marketing" {
  inherits   = ["_common"]
  cache-from = ["type=registry,ref=ghcr.io/${IMAGE_NAMESPACE}/marketing:buildcache"]
  dockerfile = "apps/marketing/Dockerfile"
  tags       = ["ghcr.io/${IMAGE_NAMESPACE}/marketing:${IMAGE_TAG}"]
  labels = {
    "service" = "snapflow-marketing"
  }
  args = {
    PUBLIC_SITE_URL                        = "https://${PUBLIC_DOMAIN}"
    PUBLIC_POSTHOG_PROJECT_KEY             = POSTHOG_PROJECT_KEY
    PUBLIC_POSTHOG_HOST                    = POSTHOG_HOST
    PUBLIC_SANCTIONED_COUNTRIES            = SANCTIONED_COUNTRIES
    PUBLIC_SANCTIONED_SUBDIVISIONS         = SANCTIONED_SUBDIVISIONS
    PUBLIC_LEGAL_ENTITY_NAME               = LEGAL_ENTITY_NAME
    PUBLIC_LEGAL_ENTITY_FORM               = LEGAL_ENTITY_FORM
    PUBLIC_LEGAL_ENTITY_STATE              = LEGAL_ENTITY_STATE
    PUBLIC_LEGAL_ENTITY_ADDRESS            = LEGAL_ENTITY_ADDRESS
    PUBLIC_LEGAL_ENTITY_EMAIL              = LEGAL_ENTITY_EMAIL
    PUBLIC_LEGAL_ENTITY_BILLING_EMAIL      = LEGAL_ENTITY_BILLING_EMAIL
    PUBLIC_LEGAL_ENTITY_PHONE              = LEGAL_ENTITY_PHONE
    PUBLIC_LEGAL_ENTITY_REGISTRATION       = LEGAL_ENTITY_REGISTRATION
    PUBLIC_LEGAL_ENTITY_VAT_ID             = LEGAL_ENTITY_VAT_ID
    PUBLIC_LEGAL_ENTITY_UK_VAT_ID          = LEGAL_ENTITY_UK_VAT_ID
    PUBLIC_LEGAL_EU_REPRESENTATIVE_NAME    = LEGAL_EU_REPRESENTATIVE_NAME
    PUBLIC_LEGAL_EU_REPRESENTATIVE_ADDRESS = LEGAL_EU_REPRESENTATIVE_ADDRESS
    PUBLIC_LEGAL_EU_REPRESENTATIVE_EMAIL   = LEGAL_EU_REPRESENTATIVE_EMAIL
    PUBLIC_LEGAL_UK_REPRESENTATIVE_NAME    = LEGAL_UK_REPRESENTATIVE_NAME
    PUBLIC_LEGAL_UK_REPRESENTATIVE_ADDRESS = LEGAL_UK_REPRESENTATIVE_ADDRESS
    PUBLIC_LEGAL_UK_REPRESENTATIVE_EMAIL   = LEGAL_UK_REPRESENTATIVE_EMAIL
    PUBLIC_LEGAL_DMCA_AGENT_NAME           = LEGAL_DMCA_AGENT_NAME
    PUBLIC_LEGAL_DMCA_AGENT_ADDRESS        = LEGAL_DMCA_AGENT_ADDRESS
    PUBLIC_LEGAL_DMCA_AGENT_EMAIL          = LEGAL_DMCA_AGENT_EMAIL
    PUBLIC_LEGAL_REMOVAL_ORDER_EMAIL       = LEGAL_REMOVAL_ORDER_EMAIL
    PUBLIC_LEGAL_SUBPROCESSOR_RPC_PROVIDER = LEGAL_SUBPROCESSOR_RPC_PROVIDER
  }
}

target "docs" {
  inherits   = ["_common"]
  cache-from = ["type=registry,ref=ghcr.io/${IMAGE_NAMESPACE}/docs:buildcache"]
  dockerfile = "apps/docs/Dockerfile"
  tags       = ["ghcr.io/${IMAGE_NAMESPACE}/docs:${IMAGE_TAG}"]
  labels = {
    "service" = "snapflow-docs"
  }
  args = {
    PUBLIC_SITE_URL            = "https://${PUBLIC_DOMAIN}"
    PUBLIC_POSTHOG_PROJECT_KEY = POSTHOG_PROJECT_KEY
    PUBLIC_POSTHOG_HOST        = POSTHOG_HOST
  }
}

target "dashboard" {
  inherits   = ["_common"]
  cache-from = ["type=registry,ref=ghcr.io/${IMAGE_NAMESPACE}/dashboard:buildcache"]
  dockerfile = "apps/dashboard/Dockerfile"
  tags       = ["ghcr.io/${IMAGE_NAMESPACE}/dashboard:${IMAGE_TAG}"]
  labels = {
    "service" = "snapflow-dashboard"
  }
  args = {
    PUBLIC_POSTHOG_HOST     = POSTHOG_HOST
    OBJECT_STORAGE_ENDPOINT = OBJECT_STORAGE_ENDPOINT
    PLATFORM_DOMAIN         = PLATFORM_DOMAIN
  }
}

target "gpu-helper" {
  inherits   = ["_common"]
  dockerfile = "images/platform/benchmark/Dockerfile"
  target     = "gpu-helper"
}

target "api" {
  inherits   = ["_common"]
  contexts   = { gpu-helper = "target:gpu-helper" }
  cache-from = ["type=registry,ref=ghcr.io/${IMAGE_NAMESPACE}/api:buildcache"]
  dockerfile = "apps/api/Dockerfile"
  tags       = ["ghcr.io/${IMAGE_NAMESPACE}/api:${IMAGE_TAG}"]
  labels = {
    "service" = "snapflow-api"
  }
  args = {
    GEOIP_EDITION = GEOIP_EDITION
  }
}

target "snapshot-manager" {
  inherits   = ["_common"]
  cache-from = ["type=registry,ref=ghcr.io/${IMAGE_NAMESPACE}/snapshot-manager:buildcache"]
  dockerfile = "apps/snapshot-manager/Dockerfile"
  tags       = ["ghcr.io/${IMAGE_NAMESPACE}/snapshot-manager:${IMAGE_TAG}"]
  labels = {
    "service" = "snapflow-snapshot-manager"
  }
}

target "edge" {
  inherits   = ["_common"]
  cache-from = ["type=registry,ref=ghcr.io/${IMAGE_NAMESPACE}/edge:buildcache"]
  dockerfile = "apps/edge/Dockerfile"
  tags       = ["ghcr.io/${IMAGE_NAMESPACE}/edge:${IMAGE_TAG}"]
  labels = {
    "service" = "snapflow-edge"
  }
}

target "origin" {
  inherits   = ["_common"]
  cache-from = ["type=registry,ref=ghcr.io/${IMAGE_NAMESPACE}/origin:buildcache"]
  dockerfile = "apps/origin/Dockerfile"
  tags       = ["ghcr.io/${IMAGE_NAMESPACE}/origin:${IMAGE_TAG}"]
  labels = {
    "service" = "snapflow-origin"
  }
}

target "sandbox" {
  context         = "."
  platforms       = ["linux/amd64", "linux/arm64"]
  cache-from      = ["type=registry,ref=ghcr.io/${IMAGE_NAMESPACE}/sandbox:buildcache"]
  no-cache-filter = ["rootfs"]
  dockerfile      = "images/sandbox/Dockerfile"
  tags            = ["ghcr.io/${IMAGE_NAMESPACE}/sandbox:${IMAGE_TAG}"]
  output          = ["type=image,oci-mediatypes=true,compression=zstd,force-compression=true"]
  labels = {
    "org.opencontainers.image.source"   = SOURCE_URL
    "org.opencontainers.image.revision" = SNAPFLOW_SOURCE_REVISION
    "service"                           = "snapflow-sandbox"
  }
}

variable "GUEST_REPOSITORY" {
  default = "ghcr.io/snapflowio/snapflow/platform"
}

variable "GUEST_VERSION" {
  default = "0.0.0-dev"
}

variable "GUEST_ARCH" {
  default = "amd64"
}

variable "GUEST_SBOM_SCANNER" {
  default = "docker.io/docker/buildkit-syft-scanner@sha256:ae4f3b554449e7e25548e7d8ccc029d17357348e30c6e3df01b92bc93654d6a9"
}

group "guest-platform" {
  targets = ["guest-core", "guest-desktop-extension", "guest-docker", "guest-benchmark"]
}

target "guest-gpu" {
  inherits   = ["guest-core"]
  dockerfile = "images/guest/kernel/Dockerfile"
  target     = "gpu"
  platforms  = ["linux/amd64"]
  output     = ["type=image,name=${GUEST_REPOSITORY}:gpu-${GUEST_VERSION}-amd64,push=true,oci-mediatypes=true,compression=zstd"]
}

target "guest" {
  name = "guest-${component}"
  matrix = {
    component = ["core", "desktop-extension", "docker", "benchmark"]
  }
  context    = "."
  dockerfile = "images/platform/${component}/Dockerfile"
  platforms  = ["linux/${GUEST_ARCH}"]
  args = {
    VERSION = GUEST_VERSION
  }
  attest = [
    "type=provenance,mode=max",
    "type=sbom,generator=${GUEST_SBOM_SCANNER}",
  ]
  output = ["type=image,name=${GUEST_REPOSITORY}:${component}-${GUEST_VERSION}-${GUEST_ARCH},push=true,oci-mediatypes=true,compression=zstd"]
}
