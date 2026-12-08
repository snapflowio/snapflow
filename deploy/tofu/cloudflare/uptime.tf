locals {
  uptime_script_name        = "snapflow-uptime"
  uptime_script_file        = "${path.module}/workers/uptime.mjs"
  uptime_compatibility_date = "2026-11-01"
  uptime_schedule           = "*/5 * * * *"
  uptime_log_sampling_rate  = 1
  uptime_sender_domain      = "alerts.${local.public_domain}"
  uptime_sender             = "uptime@${local.uptime_sender_domain}"
  uptime_alert_addresses    = ["alerts@${local.public_domain}"]
  uptime_targets = [
    { name = "site", url = "https://${local.public_domain}/api/health", accept = [200] },
    { name = "registry", url = "https://${local.registry_domain}/v2/", accept = [200, 401] },
  ]
}

resource "cloudflare_email_sending_subdomain" "uptime" {
  zone_id = data.cloudflare_zone.zone[local.public_domain].zone_id
  name    = local.uptime_sender_domain
}

resource "cloudflare_workers_kv_namespace" "uptime" {
  account_id = local.account_id
  title      = local.uptime_script_name
}

resource "cloudflare_workers_script" "uptime" {
  account_id         = local.account_id
  script_name        = local.uptime_script_name
  content_file       = local.uptime_script_file
  content_sha256     = filesha256(local.uptime_script_file)
  main_module        = basename(local.uptime_script_file)
  compatibility_date = local.uptime_compatibility_date

  bindings = [
    { name = "TARGETS", type = "json", json = jsonencode(local.uptime_targets) },
    { name = "OUTAGES", type = "kv_namespace", namespace_id = cloudflare_workers_kv_namespace.uptime.id },
    { name = "ALERTS", type = "send_email", allowed_destination_addresses = local.uptime_alert_addresses },
    { name = "ALERT_RECIPIENTS", type = "json", json = jsonencode(local.uptime_alert_addresses) },
    { name = "ALERT_SENDER", type = "plain_text", text = local.uptime_sender },
  ]

  observability = {
    enabled            = true
    head_sampling_rate = local.uptime_log_sampling_rate
    logs = {
      enabled            = true
      head_sampling_rate = local.uptime_log_sampling_rate
      invocation_logs    = true
      persist            = true
    }
    traces = {
      enabled            = false
      head_sampling_rate = local.uptime_log_sampling_rate
      persist            = true
    }
  }

  depends_on = [cloudflare_email_sending_subdomain.uptime]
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
