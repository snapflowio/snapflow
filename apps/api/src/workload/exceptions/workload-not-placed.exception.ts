/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { WorkloadErrorCode } from '../enums/workload-error-code.enum';

const WORKLOAD_NOT_PLACED_MESSAGE =
	'This is not placed on a machine. Start it once, then try again.';

export class WorkloadNotPlacedException extends BadRequestException {
	constructor() {
		super({
			code: WorkloadErrorCode.NOT_PLACED,
			message: WORKLOAD_NOT_PLACED_MESSAGE,
		});
	}
}
