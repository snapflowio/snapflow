/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PermissionPair } from '../../../organization/utils/organization-permissions.util';
import {
	SYSTEM_EXPOSURE_SERVICE,
	type SystemExposureService,
} from '../../enums/system-exposure-service.enum';

const GUEST_CONTROL_SERVICES = new Set<SystemExposureService>([
	SYSTEM_EXPOSURE_SERVICE.TOOLBOX,
	SYSTEM_EXPOSURE_SERVICE.TERMINAL,
	SYSTEM_EXPOSURE_SERVICE.DESKTOP,
	SYSTEM_EXPOSURE_SERVICE.SSH,
]);

export const SANDBOX_WRITE_PERMISSION: PermissionPair = {
	resource: 'sandboxes',
	action: 'write',
};

const TERMINAL_USE_PERMISSION: PermissionPair = {
	resource: 'terminal',
	action: 'use',
};

export function systemExposurePermission(
	service: SystemExposureService | null,
	serviceId: string | null
): PermissionPair | null {
	if (service === null || !GUEST_CONTROL_SERVICES.has(service)) return null;
	return serviceId === null
		? SANDBOX_WRITE_PERMISSION
		: TERMINAL_USE_PERMISSION;
}
