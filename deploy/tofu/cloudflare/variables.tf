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

variable "uptime_alert_addresses" {
  type        = list(string)
  sensitive   = true
  description = "Inboxes the uptime Worker emails when a target goes down and recovers, such as the team group and a backup outside the domain; each must be a verified Email Routing destination address of the account"

  validation {
    condition     = length(var.uptime_alert_addresses) > 0
    error_message = "List at least one alert address."
  }
}
