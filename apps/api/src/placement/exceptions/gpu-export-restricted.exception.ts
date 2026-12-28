/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ForbiddenException } from '@nestjs/common';
import { PlacementErrorCode } from '../enums/placement-error-code.enum';

const GPU_EXPORT_RESTRICTED_MESSAGE =
	'GPU machines are not available to this organization. CPU machines stay available.';

export class GpuExportRestrictedException extends ForbiddenException {
	constructor() {
		super({
			code: PlacementErrorCode.GPU_EXPORT_RESTRICTED,
			message: GPU_EXPORT_RESTRICTED_MESSAGE,
		});
	}
}
