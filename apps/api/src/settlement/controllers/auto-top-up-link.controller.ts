/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import {
	type AutoTopUpTurnOffDto,
	type AutoTopUpTurnOffResultDto,
	autoTopUpTurnOffResultSchema,
	autoTopUpTurnOffSchema,
} from '../dto/auto-top-up/auto-top-up.dto';
import { AutoTopUpConsentService } from '../services/auto-top-up/auto-top-up-consent.service';

@Controller('settlement/auto-top-up-links')
@ApiTags(OpenApiTag.SETTLEMENT)
@PublicEndpoint()
export class AutoTopUpLinkController {
	constructor(private readonly consents: AutoTopUpConsentService) {}

	@Post('turn-off')
	@HttpCode(HttpStatus.OK)
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope(RateLimitThrottler.CONSUMER_LINKS)
	@ApiOperation({
		summary:
			'Pause the auto top-up named by the Turn off link in an auto top-up acknowledgement email, without signing in',
		operationId: 'turnOffAutoTopUp',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: autoTopUpTurnOffResultSchema,
	})
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description: 'The link is invalid or has expired',
	})
	turnOff(
		@Body({ schema: autoTopUpTurnOffSchema }) input: AutoTopUpTurnOffDto
	): Promise<AutoTopUpTurnOffResultDto> {
		return this.consents.turnOff(input.token);
	}
}
