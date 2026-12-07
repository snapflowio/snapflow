locals {
  uptime_script_name        = "snapflow-uptime"
  uptime_script_file        = "${path.module}/workers/uptime.mjs"
  uptime_compatibility_date = "2026-11-01"
  uptime_schedule           = "*/5 * * * *"
  uptime_repository         = "snapflowio/snapflow"
  uptime_targets = [
    { name = "site", url = "https://${local.public_domain}/api/health", accept = [200] },
    { name = "registry", url = "https://${local.registry_domain}/v2/", accept = [200, 401] },
  ]
}

resource "cloudflare_workers_script" "uptime" {
  account_id         = local.account_id
  script_name        = local.uptime_script_name
  content_file       = local.uptime_script_file
  content_sha256     = filesha256(local.uptime_script_file)
  main_module        = basename(local.uptime_script_file)
  compatibility_date = local.uptime_compatibility_date

  bindings = concat(
    [
      { name = "TARGETS", type = "json", json = jsonencode(local.uptime_targets) },
      { name = "GITHUB_REPOSITORY", type = "plain_text", text = local.uptime_repository },
      { name = "GITHUB_TOKEN", type = "secret_text", text = var.uptime_github_token },
    ],
    var.uptime_issue_assignee == "" ? [] : [
      { name = "ISSUE_ASSIGNEE", type = "plain_text", text = var.uptime_issue_assignee },
    ],
  )

  observability = {
    enabled = true
  }
}

resource "cloudflare_workers_script_subdomain" "uptime" {
  account_id       = local.account_id
  script_name      = cloudflare_workers_script.uptime.script_name
  enabled          = false
  previews_enabled = false
}

resource "cloudflare_workers_cron_trigger" "uptime" {
  account_id  = local.account_id
  script_name = cloudflare_workers_script.uptime.script_name
  schedules   = [{ cron = local.uptime_schedule }]
}
