/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ConflictException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { WorkloadErrorCode } from '../enums/workload-error-code.enum';

export class PaymentHoldException extends ConflictException {
	constructor() {
		super(
			apiError(
				WorkloadErrorCode.STATE_INVALID,
				'It is paused for payment and continues by itself once it can be paid again. Check the balance, the monthly spend limit and the spending permission on the Billing page.'
			)
		);
	}
}
