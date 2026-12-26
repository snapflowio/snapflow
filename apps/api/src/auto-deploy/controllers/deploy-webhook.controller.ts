/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import {
	DEPLOY_WEBHOOK_PATH,
	DEPLOY_WEBHOOK_ROUTE,
} from '../constants/auto-deploy-route.constants';
import {
	type DeployWebhookResultDto,
	deployWebhookResultSchema,
} from '../dto/auto-deploy.dto';
import { DeployWebhookService } from '../services/deploy-webhook.service';

@Controller(DEPLOY_WEBHOOK_PATH)
@ApiTags(OpenApiTag.DEPLOYMENTS)
@ApiErrorResponse()
@PublicEndpoint()
export class DeployWebhookController {
	constructor(private readonly webhooks: DeployWebhookService) {}

	@Post(DEPLOY_WEBHOOK_ROUTE)
	@SkipThrottle({ [RateLimitThrottler.ANONYMOUS]: true })
	@ThrottlerScope(
		RateLimitThrottler.DEPLOY_WEBHOOK_ADDRESS,
		RateLimitThrottler.DEPLOY_WEBHOOK_TARGET
	)
	@ApiOperation({
		summary: 'Deploy a service by webhook',
		description:
			'The refresh token in the URL is the credential. Takes push webhooks of GitHub, GitLab, Gitea and Bitbucket, merge request and pull request webhooks of GitLab, Gitea and Bitbucket for the previews of an application, image webhooks of Docker Hub, GitHub Packages and registries that send distribution notifications, an object with an image reference, or no body to deploy right away. A push that does not match the settings of the service is ignored, and the response says why.',
		operationId: 'deployByWebhook',
	})
	@ApiBody({
		required: false,
		schema: { type: 'object', additionalProperties: true },
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: deployWebhookResultSchema,
	})
	receiveDeployWebhook(
		@Param('refreshToken') refreshToken: string,
		@Req() request: Request
	): Promise<DeployWebhookResultDto> {
		return this.webhooks.receive(refreshToken, request);
	}
}
