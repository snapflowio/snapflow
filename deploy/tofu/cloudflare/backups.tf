data "cloudflare_account_api_token_permission_groups_list" "r2_bucket" {
  for_each = local.r2_bucket_permission_groups

  account_id = local.account_id
  name       = each.value
}

locals {
  r2_bucket_permission_group_ids = {
    for access, group in data.cloudflare_account_api_token_permission_groups_list.r2_bucket :
    access => one([for result in group.result : result.id if result.name == local.r2_bucket_permission_groups[access]])
  }
}

resource "cloudflare_r2_bucket" "backup" {
  for_each = local.backup_buckets

  account_id   = local.account_id
  name         = each.value
  jurisdiction = local.jurisdiction

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_r2_bucket_lifecycle" "backup" {
  for_each = cloudflare_r2_bucket.backup

  account_id   = local.account_id
  bucket_name  = each.value.name
  jurisdiction = local.jurisdiction
  rules = concat(
    [{
      id         = "abort-incomplete-multipart-uploads"
      enabled    = true
      conditions = { prefix = "" }
      abort_multipart_uploads_transition = {
        condition = { type = "Age", max_age = local.backup_multipart_abort_days * local.seconds_per_day }
      }
    }],
    contains(keys(local.backup_expiry_days), each.key) ? [{
      id         = "expire-backups"
      enabled    = true
      conditions = { prefix = "" }
      delete_objects_transition = {
        condition = { type = "Age", max_age = local.backup_expiry_days[each.key] * local.seconds_per_day }
      }
    }] : [],
  )
}

resource "cloudflare_r2_bucket_lock" "backup" {
  for_each = local.backup_locks

  account_id   = local.account_id
  bucket_name  = cloudflare_r2_bucket.backup[each.key].name
  jurisdiction = local.jurisdiction
  rules = [{
    id        = "retain-${each.key}"
    enabled   = true
    prefix    = each.value.prefix
    condition = { type = "Age", max_age_seconds = each.value.days * local.seconds_per_day }
  }]
}

resource "cloudflare_account_token" "backup" {
  for_each = local.backup_credentials

  account_id = local.account_id
  name       = "${local.backup_token_prefix}-${each.key}"
  policies = [
    for access in keys(local.r2_bucket_permission_groups) : {
      effect            = "allow"
      permission_groups = [{ id = local.r2_bucket_permission_group_ids[access] }]
      resources = jsonencode({
        for bucket in each.value[access] :
        "com.cloudflare.edge.r2.bucket.${local.account_id}_${local.jurisdiction}_${cloudflare_r2_bucket.backup[bucket].name}" => "*"
      })
    } if length(each.value[access]) > 0
  ]
}

output "backup_credentials" {
  description = "Each backup workload's R2 S3 credentials, which deploy/scripts/tofu.sh copies to snapflow/backups/<workload> in OpenBao after an apply"
  sensitive   = true
  value = {
    for workload, token in cloudflare_account_token.backup : workload => {
      access-key-id     = token.id
      secret-access-key = sha256(token.value)
    }
  }
}
