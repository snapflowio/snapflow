/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotFoundException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { WorkloadErrorCode } from '../enums/workload-error-code.enum';

export class WorkloadNotFoundException extends NotFoundException {
	constructor(id: string) {
		super(
			apiError(
				WorkloadErrorCode.NOT_FOUND,
				`Workload ${id} was not found. It may have been deleted; reload its owner and try again.`
			)
		);
	}
}
