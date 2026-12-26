/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	HttpCode,
	HttpStatus,
	Param,
	Post,
	Req,
	Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { GIT_PROVIDER_ROUTE } from '../../git-provider/constants/git-provider.constants';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import type { GithubWebhookResult } from '../dto/auto-deploy.dto';
import { GithubWebhookService } from '../services/github-webhook.service';

@Controller(GIT_PROVIDER_ROUTE.CONTROLLER)
@ApiExcludeController()
@PublicEndpoint()
export class GithubWebhookController {
	constructor(private readonly webhooks: GithubWebhookService) {}

	@Post(GIT_PROVIDER_ROUTE.GITHUB_WEBHOOK)
	@HttpCode(HttpStatus.OK)
	@SkipThrottle({ [RateLimitThrottler.ANONYMOUS]: true })
	@ThrottlerScope(RateLimitThrottler.DEPLOY_WEBHOOK_ADDRESS)
	receiveGithubWebhook(
		@Param('providerId') providerId: string,
		@Req() request: Request,
		@Res({ passthrough: true }) response: Response
	): Promise<GithubWebhookResult> {
		return this.webhooks.receive(providerId, request, response);
	}
}
