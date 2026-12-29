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

export function ApiPaymentRequiredResponse(): MethodDecorator & ClassDecorator {
	return ApiResponse({
		status: HttpStatus.PAYMENT_REQUIRED,
		description:
			'The start would exceed what the organization or the API key may spend, or the spending permission does not cover the sandbox',
		standardSchema: paymentRequiredErrorSchema,
	});
}
