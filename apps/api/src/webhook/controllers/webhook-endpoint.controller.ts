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
	Delete,
	Get,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Patch,
	Post,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import type { Request } from 'express';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { AllProjectsAccessGuard } from '../../organization/guards/all-projects-access.guard';
import {
	type WebhookDeliveryDto,
	webhookDeliverySchema,
} from '../dto/webhook-delivery.dto';
import {
	type CreateWebhookEndpointDto,
	createWebhookEndpointSchema,
	type UpdateWebhookEndpointDto,
	updateWebhookEndpointSchema,
	type WebhookEndpointDto,
	type WebhookEndpointPageDto,
	type WebhookEndpointSecretDto,
	webhookEndpointPageSchema,
	webhookEndpointSchema,
	webhookEndpointSecretSchema,
} from '../dto/webhook-endpoint.dto';
import { WebhookEndpointService } from '../services/webhook-endpoint.service';

const ENDPOINT_ID_PARAM = 'endpointId';

function endpointIdOf(request: Request): string | string[] | undefined {
	return request.params[ENDPOINT_ID_PARAM];
}

function endpointAuditBody(
	request: TypedRequest<Partial<CreateWebhookEndpointDto>>
) {
	return { url: request.body.url, eventTypes: request.body.eventTypes };
}

@Controller('webhooks/endpoints')
@ThrottlerScope(RateLimitThrottler.WEBHOOKS)
@ApiTags(OpenApiTag.WEBHOOKS)
export class WebhookEndpointController {
	constructor(private readonly endpoints: WebhookEndpointService) {}

	@Get()
	@ApiOperation({
		operationId: 'listWebhookEndpoints',
		summary: 'List webhook endpoints',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: webhookEndpointPageSchema,
	})
	@RequiredOrganizationPermissions({ webhooks: ['read'] })
	list(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<WebhookEndpointPageDto> {
		return this.endpoints.list(
			context.organizationId,
			query.limit,
			query.cursor
		);
	}

	@Get(`:${ENDPOINT_ID_PARAM}`)
	@ApiOperation({
		operationId: 'getWebhookEndpoint',
		summary: 'Get a webhook endpoint',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: webhookEndpointSchema,
	})
	@RequiredOrganizationPermissions({ webhooks: ['read'] })
	get(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(ENDPOINT_ID_PARAM, ParseUUIDPipe) endpointId: string
	): Promise<WebhookEndpointDto> {
		return this.endpoints.get(context.organizationId, endpointId);
	}

	@Post()
	@ApiOperation({
		operationId: 'createWebhookEndpoint',
		summary: 'Create a webhook endpoint and return its signing secret once',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: webhookEndpointSecretSchema,
	})
	@RequiredOrganizationPermissions({ webhooks: ['write'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.WEBHOOK_ENDPOINT,
		targetIdFromResult: (result: WebhookEndpointSecretDto) =>
			result.endpoint.id,
		requestMetadata: { body: endpointAuditBody },
	})
	create(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Body({ schema: createWebhookEndpointSchema })
		input: CreateWebhookEndpointDto
	): Promise<WebhookEndpointSecretDto> {
		return this.endpoints.create(context.organizationId, input);
	}

	@Patch(`:${ENDPOINT_ID_PARAM}`)
	@ApiOperation({
		operationId: 'updateWebhookEndpoint',
		summary: 'Update, enable or disable a webhook endpoint',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: webhookEndpointSchema,
	})
	@RequiredOrganizationPermissions({ webhooks: ['write'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.WEBHOOK_ENDPOINT,
		targetIdFromRequest: endpointIdOf,
		requestMetadata: { body: endpointAuditBody },
	})
	update(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(ENDPOINT_ID_PARAM, ParseUUIDPipe) endpointId: string,
		@Body({ schema: updateWebhookEndpointSchema })
		input: UpdateWebhookEndpointDto
	): Promise<WebhookEndpointDto> {
		return this.endpoints.update(context.organizationId, endpointId, input);
	}

	@Delete(`:${ENDPOINT_ID_PARAM}`)
	@ApiOperation({
		operationId: 'deleteWebhookEndpoint',
		summary: 'Delete a webhook endpoint and its delivery log',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequiredOrganizationPermissions({ webhooks: ['delete'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.WEBHOOK_ENDPOINT,
		targetIdFromRequest: endpointIdOf,
	})
	delete(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(ENDPOINT_ID_PARAM, ParseUUIDPipe) endpointId: string
	): Promise<void> {
		return this.endpoints.delete(context.organizationId, endpointId);
	}

	@Post(`:${ENDPOINT_ID_PARAM}/secret/rotate`)
	@ApiOperation({
		operationId: 'rotateWebhookEndpointSecret',
		summary:
			'Rotate the signing secret; the previous secret keeps signing for 24 hours',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: webhookEndpointSecretSchema,
	})
	@RequiredOrganizationPermissions({ webhooks: ['write'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.ROTATE_SECRET,
		targetType: AuditTarget.WEBHOOK_ENDPOINT,
		targetIdFromRequest: endpointIdOf,
	})
	rotateSecret(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(ENDPOINT_ID_PARAM, ParseUUIDPipe) endpointId: string
	): Promise<WebhookEndpointSecretDto> {
		return this.endpoints.rotateSecret(context.organizationId, endpointId);
	}

	@Post(`:${ENDPOINT_ID_PARAM}/test`)
	@ApiOperation({
		operationId: 'sendWebhookTestEvent',
		summary: 'Queue a webhook.test event to this endpoint',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: webhookDeliverySchema,
	})
	@RequiredOrganizationPermissions({ webhooks: ['write'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.SEND_TEST,
		targetType: AuditTarget.WEBHOOK_ENDPOINT,
		targetIdFromRequest: endpointIdOf,
	})
	sendTest(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(ENDPOINT_ID_PARAM, ParseUUIDPipe) endpointId: string
	): Promise<WebhookDeliveryDto> {
		return this.endpoints.sendTest(context.organizationId, endpointId);
	}
}
