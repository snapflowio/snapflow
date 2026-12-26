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

export function systemExposureTargetReference(
	service: SystemExposureService | null,
	workloadId: string
): string | null {
	return service === SYSTEM_EXPOSURE_SERVICE.LOGS ? workloadId : null;
}
