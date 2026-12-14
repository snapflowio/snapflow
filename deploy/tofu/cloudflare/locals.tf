locals {
  settings = {
    for pair in regexall("(?m)^([A-Z0-9_]+)=(.*)$", file(var.cluster_settings_file)) : pair[0] => pair[1]
  }
  account_id = regex("^https://([0-9a-f]{32})\\.r2\\.cloudflarestorage\\.com/?$", local.settings.OBJECT_STORAGE_ENDPOINT)[0]

  seconds_per_day = 86400
  jurisdiction    = "default"

  object_bucket   = local.settings.OBJECT_STORAGE_BUCKET
  snapshot_bucket = local.settings.OBJECT_STORAGE_SNAPSHOT_BUCKET
  storage_buckets = toset([local.object_bucket, local.snapshot_bucket])

  object_multipart_abort_days = 1
  staging_prefix              = "direct-uploads/"
  staging_expiry_days         = 1

  backup_buckets = {
    postgres       = local.settings.BACKUP_S3_POSTGRES_BUCKET
    postgres-vault = local.settings.BACKUP_S3_POSTGRES_VAULT_BUCKET
    openbao        = local.settings.BACKUP_S3_OPENBAO_BUCKET
    k3s            = local.settings.BACKUP_S3_K3S_BUCKET
    tofu-state     = local.settings.TOFU_STATE_BUCKET
  }
  postgres_cluster            = "snapflow-postgres"
  backup_multipart_abort_days = 7
  backup_retention_days       = 30
  backup_expiry_days = {
    postgres-vault = local.backup_retention_days + local.postgres_vault_expiry_margin_days
    openbao        = local.backup_retention_days
  }
  postgres_vault_expiry_margin_days = 5
  backup_locks = {
    postgres       = { prefix = "${local.postgres_cluster}/wals/", days = 14 }
    postgres-vault = { prefix = "", days = local.backup_retention_days }
    openbao        = { prefix = "", days = 14 }
    k3s            = { prefix = "", days = 6 }
  }

  backup_token_prefix = "snapflow-backups"
  r2_bucket_permission_groups = {
    read  = "Workers R2 Storage Bucket Item Read"
    write = "Workers R2 Storage Bucket Item Write"
  }
  backup_credentials = {
    postgres       = { read = [], write = ["postgres"] }
    postgres-vault = { read = ["postgres"], write = ["postgres-vault"] }
    openbao        = { read = [], write = ["openbao"] }
    k3s            = { read = [], write = ["k3s"] }
    tofu           = { read = [], write = ["tofu-state"] }
    recovery       = { read = keys(local.backup_buckets), write = [] }
  }
}
