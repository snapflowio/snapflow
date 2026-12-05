locals {
  settings = {
    for pair in regexall("(?m)^([A-Z0-9_]+)=(.*)$", file(var.cluster_settings_file)) : pair[0] => pair[1]
  }

  owner          = "snapflowio"
  repository     = "snapflow"
  default_branch = "main"
  release_tags   = "refs/tags/v*"

  admin_repository_role_id = 5
  automation_app_id        = 5586776
  github_actions_app_id    = 15368
  required_check           = "CI passed"
  release_reviewer         = "BryanLawless"

  environments = {
    automation = { reviewed = false }
    beta       = { reviewed = false }
    stable     = { reviewed = true }
  }

  imported_actions_variables = {
    POSTHOG_HOST                  = local.settings.POSTHOG_HOST
    POSTHOG_PROJECT_KEY           = local.settings.POSTHOG_PROJECT_KEY
    SNAPFLOW_AUTOMATION_CLIENT_ID = "Iv23liRbCsBn7kD6p6RO"
  }

  actions_variables = merge(local.imported_actions_variables, {
    PUBLIC_SITE_URL       = "https://${local.settings.PUBLIC_DOMAIN}"
    UPTIME_ISSUE_ASSIGNEE = local.release_reviewer
  })
}
