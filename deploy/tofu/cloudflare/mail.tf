locals {
  mail_report_address = "bryan.lawless@${local.public_domain}"
  workspace_mx        = "smtp.google.com"

  mta_sts_host               = "mta-sts.${local.public_domain}"
  mta_sts_script_name        = "snapflow-mta-sts"
  mta_sts_script_file        = "${path.module}/workers/mta-sts.mjs"
  mta_sts_compatibility_date = "2026-11-01"
  mta_sts_max_age_days       = 7
  mta_sts_max_age_seconds    = local.mta_sts_max_age_days * local.seconds_per_day
  mta_sts_policy_id_length   = 32
  mta_sts_policy = join("\r\n", [
    "version: STSv1",
    "mode: enforce",
    "mx: ${local.workspace_mx}",
    "max_age: ${local.mta_sts_max_age_seconds}",
    "",
  ])
  mta_sts_policy_id = substr(sha256(local.mta_sts_policy), 0, local.mta_sts_policy_id_length)
}

resource "cloudflare_workers_script" "mta_sts" {
  account_id         = local.account_id
  script_name        = local.mta_sts_script_name
  content_file       = local.mta_sts_script_file
  content_sha256     = filesha256(local.mta_sts_script_file)
  main_module        = basename(local.mta_sts_script_file)
  compatibility_date = local.mta_sts_compatibility_date

  bindings = [
    { name = "POLICY", type = "plain_text", text = local.mta_sts_policy },
  ]
}

resource "cloudflare_workers_script_subdomain" "mta_sts" {
  account_id       = local.account_id
  script_name      = cloudflare_workers_script.mta_sts.script_name
  enabled          = false
  previews_enabled = false
}

resource "cloudflare_workers_custom_domain" "mta_sts" {
  account_id = local.account_id
  zone_id    = data.cloudflare_zone.zone[local.public_domain].zone_id
  hostname   = local.mta_sts_host
  service    = cloudflare_workers_script.mta_sts.script_name
}
