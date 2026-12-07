variable "state_passphrase" {
  type        = string
  sensitive   = true
  description = "Encrypts this configuration's state in R2; at least 16 characters, kept in the recovery kit"
}

variable "cluster_settings_file" {
  type        = string
  default     = "../../clusters/production/cluster-settings.env"
  description = "Flux's cluster settings, the single source of the bucket names, endpoints and location"
}

variable "ansible_inventory_file" {
  type        = string
  default     = "../../ansible/inventory.yml"
  description = "The Ansible inventory, the single source of each standalone edge's public host and address"
}

variable "uptime_github_token" {
  type        = string
  sensitive   = true
  description = "Fine-grained GitHub token for the uptime Worker: repository snapflowio/snapflow only, Issues read and write; it opens and closes the outage issues"
}

variable "uptime_issue_assignee" {
  type        = string
  default     = ""
  description = "GitHub login the uptime Worker assigns outage issues to; empty assigns nobody"
}
