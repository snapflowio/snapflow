/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { paymentRequiredErrorSchema } from '../../workload/dto/placement-error.dto';

export function ApiVolumePaymentRequiredResponse(): MethodDecorator {
	return ApiResponse({
		status: HttpStatus.PAYMENT_REQUIRED,
		description:
			'The balance of the organization or its spending permission cannot cover the storage this volume would use',
		standardSchema: paymentRequiredErrorSchema,
	});
}
