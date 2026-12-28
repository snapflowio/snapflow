/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum EnvironmentErrorCode {
	NOT_FOUND = 'environment_not_found',
	NAME_RESERVED = 'environment_name_reserved',
	NAME_TAKEN = 'environment_name_taken',
	DEFAULT_NOT_RENAMABLE = 'environment_default_not_renamable',
	DEFAULT_NOT_DELETABLE = 'environment_default_not_deletable',
	HAS_SERVICES = 'environment_has_services',
	HAS_SANDBOXES = 'environment_has_sandboxes',
	SERVICES_OUT_OF_REACH = 'environment_services_out_of_reach',
	MACHINE_REQUIRED = 'environment_machine_required',
	MACHINE_NOT_ALLOWED = 'environment_machine_not_allowed',
	MACHINE_NOT_FOUND = 'environment_machine_not_found',
	MACHINE_UNAVAILABLE = 'environment_machine_unavailable',
	MACHINE_FULL = 'environment_machine_full',
}
