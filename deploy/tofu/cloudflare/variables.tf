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

variable "uptime_alert_address" {
  type        = string
  sensitive   = true
  description = "Inbox the uptime Worker emails when a target goes down and recovers; must be a verified Email Routing destination address of the account"
}
