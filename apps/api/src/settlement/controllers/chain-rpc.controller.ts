/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { AllowImpersonation } from '../../auth/decorators/allow-impersonation.decorator';
import { SanctionedPersonAccess } from '../../auth/decorators/sanctioned-person-access.decorator';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { TermsAcceptanceExempt } from '../../legal/decorators/terms-acceptance-exempt.decorator';
import {
	type ChainRpcRequestDto,
	chainRpcRequestSchema,
} from '../dto/chain/chain-rpc.dto';
import { ChainRpcProxyService } from '../services/chain/chain-rpc-proxy.service';

@Controller('settlement/rpc')
@ApiExcludeController()
@TermsAcceptanceExempt()
@SanctionedPersonAccess()
@ThrottlerScope(
	RateLimitThrottler.CHAIN_RPC,
	RateLimitThrottler.CHAIN_RPC_HEAVY,
	RateLimitThrottler.CHAIN_RPC_HEAVY_PLATFORM
)
export class ChainRpcController {
	constructor(private readonly proxy: ChainRpcProxyService) {}

	@Post()
	@HttpCode(HttpStatus.OK)
	@AllowImpersonation()
	forward(
		@Body({ schema: chainRpcRequestSchema }) request: ChainRpcRequestDto
	): Promise<unknown> {
		return this.proxy.forward(request);
	}
}
