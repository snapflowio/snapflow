/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, Headers, HttpStatus, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { CLOUDFLARE_WEBHOOK_AUTH_HEADER } from '../constants/domain.constants';
import {
	type CloudflareCustomHostnameWebhookDto,
	cloudflareCustomHostnameWebhookSchema,
} from '../dto/cloudflare-webhook.dto';
import { CloudflareWebhookService } from '../services/cloudflare-webhook.service';

@Controller('webhooks/cloudflare/custom-hostnames')
@ApiExcludeController()
export class CloudflareWebhookController {
	constructor(private readonly webhooks: CloudflareWebhookService) {}

	@Post()
	@ApiEmptyResponse({ status: HttpStatus.ACCEPTED })
	@PublicEndpoint()
	accept(
		@Headers(CLOUDFLARE_WEBHOOK_AUTH_HEADER)
		providedSecret: string | undefined,
		@Body({ schema: cloudflareCustomHostnameWebhookSchema })
		payload: CloudflareCustomHostnameWebhookDto
	): Promise<void> {
		return this.webhooks.accept(providedSecret, payload);
	}
}
