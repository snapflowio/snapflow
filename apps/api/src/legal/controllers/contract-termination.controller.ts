/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Body,
	Controller,
	HttpCode,
	HttpStatus,
	Post,
	Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import {
	CONTRACT_TERMINATION_LINK_INVALID_MESSAGE,
	CONTRACT_TERMINATION_ROUTE,
	CONTRACT_TERMINATION_VERIFICATION_FAILED_MESSAGE,
} from '../constants/contract-termination.constants';
import {
	type ConfirmContractTerminationDto,
	type ContractTerminationDto,
	type ContractTerminationRequestReceiptDto,
	confirmContractTerminationSchema,
	contractTerminationRequestReceiptSchema,
	contractTerminationSchema,
	type RequestContractTerminationDto,
	requestContractTerminationSchema,
} from '../dto/contract-termination.dto';
import { ContractTerminationService } from '../services/contract-termination.service';
import { acceptanceClient } from '../utils/acceptance-client.util';

@Controller(CONTRACT_TERMINATION_ROUTE)
@ApiTags(OpenApiTag.LEGAL)
@PublicEndpoint()
@SkipThrottle({ authenticated: true })
@ThrottlerScope(RateLimitThrottler.CONSUMER_LINKS)
export class ContractTerminationController {
	constructor(private readonly terminations: ContractTerminationService) {}

	@Post()
	@HttpCode(HttpStatus.ACCEPTED)
	@ApiOperation({
		summary:
			'Ask to withdraw from or cancel the contract without signing in. A confirmation link goes to the email address when it belongs to an account; the answer is the same either way',
		operationId: 'requestContractTermination',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: contractTerminationRequestReceiptSchema,
	})
	@ApiResponse({
		status: HttpStatus.FORBIDDEN,
		description: CONTRACT_TERMINATION_VERIFICATION_FAILED_MESSAGE,
	})
	request(
		@Body({ schema: requestContractTerminationSchema })
		input: RequestContractTerminationDto,
		@Req() request: Request
	): Promise<ContractTerminationRequestReceiptDto> {
		return this.terminations.request(input, request.ip);
	}

	@Post('confirm')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary:
			'Confirm a withdrawal or cancellation with the link from the email: records it, stops all compute in the organizations where the account is the only owner, opens the export window and sends an acknowledgement with date and time',
		operationId: 'confirmContractTermination',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: contractTerminationSchema,
	})
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description: CONTRACT_TERMINATION_LINK_INVALID_MESSAGE,
	})
	confirm(
		@Body({ schema: confirmContractTerminationSchema })
		input: ConfirmContractTerminationDto,
		@Req() request: Request
	): Promise<ContractTerminationDto> {
		return this.terminations.confirm(input.token, acceptanceClient(request));
	}
}
