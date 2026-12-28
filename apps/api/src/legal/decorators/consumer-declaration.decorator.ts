/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { applyDecorators, HttpStatus, UseGuards } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import {
	CONSUMER_DECLARATION_MESSAGE,
	IMMEDIATE_PERFORMANCE_MESSAGE,
} from '../constants/consumer-declaration.constants';
import {
	FundingDeclarationGuard,
	ImmediatePerformanceGuard,
} from '../guards/consumer-declaration.guard';

const IMMEDIATE_PERFORMANCE_RESPONSE = ApiResponse({
	status: HttpStatus.FORBIDDEN,
	description: `${IMMEDIATE_PERFORMANCE_MESSAGE} (code consumer_immediate_performance_required)`,
});

export function RequireImmediatePerformance(): MethodDecorator {
	return applyDecorators(
		UseGuards(ImmediatePerformanceGuard),
		IMMEDIATE_PERFORMANCE_RESPONSE
	);
}

export function RequireFundingDeclaration(): MethodDecorator {
	return applyDecorators(
		UseGuards(FundingDeclarationGuard),
		ApiResponse({
			status: HttpStatus.CONFLICT,
			description: `${CONSUMER_DECLARATION_MESSAGE} (code billing_profile_required)`,
		}),
		IMMEDIATE_PERFORMANCE_RESPONSE
	);
}
