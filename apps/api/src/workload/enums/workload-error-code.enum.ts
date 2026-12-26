/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum WorkloadErrorCode {
	NOT_FOUND = 'workload_not_found',
	NOT_PLACED = 'workload_not_placed',
	QUOTA_EXCEEDED = 'workload_quota_exceeded',
	RESOURCE_LIMIT_EXCEEDED = 'workload_resource_limit_exceeded',
	PERSISTENT_NOT_ALLOWED = 'persistent_workload_not_allowed',
	STATE_CHANGE_IN_PROGRESS = 'workload_state_change_in_progress',
	NO_AVAILABLE_MACHINE = 'no_available_machine',
	STATE_INVALID = 'workload_state_invalid',
	ERRORED = 'workload_errored',
	MODE_INVALID = 'workload_mode_invalid',
	NETWORK_POLICY_INVALID = 'workload_network_policy_invalid',
	NETWORK_POLICY_LOCKED = 'workload_network_policy_locked',
	VOLUME_CONFIG_INVALID = 'workload_volume_config_invalid',
	PAUSE_NOT_SUPPORTED = 'workload_pause_not_supported',
	CAPABILITY_UNAVAILABLE = 'workload_capability_unavailable',
	GPU_WITH_DOCKER = 'workload_gpu_with_docker',
	DISK_TOO_SMALL = 'workload_disk_too_small',
	RESIZE_INVALID = 'workload_resize_invalid',
	BACKUP_UNAVAILABLE = 'workload_backup_unavailable',
	RECOVERY_TOO_SOON = 'workload_recovery_too_soon',
	ABUSE_HOLD = 'workload_abuse_hold',
	ABUSE_RESTRICTED = 'workload_abuse_restricted',
}
