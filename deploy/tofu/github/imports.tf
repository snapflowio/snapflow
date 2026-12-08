import {
  to = github_repository.snapflow
  id = local.repository
}

import {
  to = github_branch_default.snapflow
  id = local.repository
}

import {
  to = github_repository_vulnerability_alerts.snapflow
  id = local.repository
}

import {
  to = github_repository_dependabot_security_updates.snapflow
  id = local.repository
}

import {
  to = github_actions_repository_permissions.snapflow
  id = local.repository
}

import {
  to = github_workflow_repository_permissions.snapflow
  id = local.repository
}

import {
  for_each = local.actions_variables
  to       = github_actions_variable.snapflow[each.key]
  id       = "${local.repository}:${each.key}"
}

import {
  to = github_repository_ruleset.main
  id = "${local.repository}:28280838"
}

import {
  to = github_repository_ruleset.release_tags
  id = "${local.repository}:28280840"
}

import {
  for_each = local.environments
  to       = github_repository_environment.release[each.key]
  id       = "${local.repository}:${each.key}"
}

import {
  for_each = {
    automation = 68586341
    beta       = 68586342
    stable     = 68586343
  }
  to = github_repository_environment_deployment_policy.release[each.key]
  id = "${local.repository}:${each.key}:${each.value}"
}
