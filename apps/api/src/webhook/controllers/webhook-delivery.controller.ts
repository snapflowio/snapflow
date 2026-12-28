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
	Get,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { AllProjectsAccessGuard } from '../../organization/guards/all-projects-access.guard';
import {
	type WebhookDeliveryAttemptDto,
	type WebhookDeliveryDto,
	type WebhookDeliveryPageDto,
	type WebhookDeliveryQueryDto,
	webhookDeliveryAttemptSchema,
	webhookDeliveryPageSchema,
	webhookDeliveryQuerySchema,
	webhookDeliverySchema,
} from '../dto/webhook-delivery.dto';
import { WebhookDeliveryService } from '../services/webhook-delivery.service';

const ENDPOINT_ID_PARAM = 'endpointId';
const DELIVERY_ID_PARAM = 'deliveryId';

@Controller(`webhooks/endpoints/:${ENDPOINT_ID_PARAM}/deliveries`)
@ThrottlerScope(RateLimitThrottler.WEBHOOKS)
@UseGuards(AllProjectsAccessGuard)
@ApiTags(OpenApiTag.WEBHOOKS)
export class WebhookDeliveryController {
	constructor(private readonly deliveries: WebhookDeliveryService) {}

	@Get()
	@ApiOperation({
		operationId: 'listWebhookDeliveries',
		summary: 'List deliveries to a webhook endpoint, newest first',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: webhookDeliveryPageSchema,
	})
	@RequiredOrganizationPermissions({ webhooks: ['read'] })
	list(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(ENDPOINT_ID_PARAM, ParseUUIDPipe) endpointId: string,
		@Query({ schema: webhookDeliveryQuerySchema })
		query: WebhookDeliveryQueryDto
	): Promise<WebhookDeliveryPageDto> {
		return this.deliveries.list(context.organizationId, endpointId, query);
	}

	@Get(`:${DELIVERY_ID_PARAM}/attempts`)
	@ApiOperation({
		operationId: 'listWebhookDeliveryAttempts',
		summary: 'List the attempts of a webhook delivery, newest first',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: webhookDeliveryAttemptSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ webhooks: ['read'] })
	attempts(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(ENDPOINT_ID_PARAM, ParseUUIDPipe) endpointId: string,
		@Param(DELIVERY_ID_PARAM, ParseUUIDPipe) deliveryId: string
	): Promise<WebhookDeliveryAttemptDto[]> {
		return this.deliveries.attempts(
			context.organizationId,
			endpointId,
			deliveryId
		);
	}

	@Post(`:${DELIVERY_ID_PARAM}/resend`)
	@ApiOperation({
		operationId: 'resendWebhookDelivery',
		summary: 'Queue another attempt of a webhook delivery',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: webhookDeliverySchema,
	})
	@RequiredOrganizationPermissions({ webhooks: ['write'] })
	@Audit({
		action: AuditAction.RESEND,
		targetType: AuditTarget.WEBHOOK_DELIVERY,
		targetIdFromRequest: (request) => request.params[DELIVERY_ID_PARAM],
	})
	resend(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(ENDPOINT_ID_PARAM, ParseUUIDPipe) endpointId: string,
		@Param(DELIVERY_ID_PARAM, ParseUUIDPipe) deliveryId: string
	): Promise<WebhookDeliveryDto> {
		return this.deliveries.resend(
			context.organizationId,
			endpointId,
			deliveryId
		);
	}
}
