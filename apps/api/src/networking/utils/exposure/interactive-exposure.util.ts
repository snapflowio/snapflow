/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SYSTEM_EXPOSURE_SERVICE,
	type SystemExposureService,
} from '../../enums/system-exposure-service.enum';

const INTERACTIVE_SERVICES = new Set<SystemExposureService>([
	SYSTEM_EXPOSURE_SERVICE.TERMINAL,
	SYSTEM_EXPOSURE_SERVICE.DESKTOP,
	SYSTEM_EXPOSURE_SERVICE.TOOLBOX,
]);

export function isInteractiveExposure({
	systemService,
}: {
	systemService?: SystemExposureService | null;
}): boolean {
	return systemService != null && INTERACTIVE_SERVICES.has(systemService);
}

export function isWorkloadActivity({
	systemService,
}: {
	systemService: SystemExposureService | null;
}): boolean {
	return systemService === null || INTERACTIVE_SERVICES.has(systemService);
}
