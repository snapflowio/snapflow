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
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { AllProjectsAccessGuard } from '../../organization/guards/all-projects-access.guard';
import {
	type NotificationDeliveryAttemptDto,
	type NotificationDeliveryDto,
	type NotificationDeliveryPageDto,
	notificationDeliveryAttemptSchema,
	notificationDeliveryPageSchema,
	notificationDeliverySchema,
} from '../dto/notification-delivery.dto';
import { NotificationDeliveryService } from '../services/notification-delivery.service';

const CHANNEL_ID_PARAM = 'channelId';
const DELIVERY_ID_PARAM = 'deliveryId';

@Controller(`notification-channels/:${CHANNEL_ID_PARAM}/deliveries`)
@RequiredOrganizationPermissions({ notifications: ['write'] })
@UseGuards(AllProjectsAccessGuard)
@ApiTags(OpenApiTag.NOTIFICATION_CHANNELS)
export class NotificationDeliveryController {
	constructor(private readonly deliveries: NotificationDeliveryService) {}

	@Get()
	@ApiOperation({
		operationId: 'listNotificationDeliveries',
		summary: 'List notifications sent to a channel, newest first',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: notificationDeliveryPageSchema,
	})
	list(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(CHANNEL_ID_PARAM, ParseUUIDPipe) channelId: string,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<NotificationDeliveryPageDto> {
		return this.deliveries.list(context.organizationId, channelId, query);
	}

	@Get(`:${DELIVERY_ID_PARAM}/attempts`)
	@ApiOperation({
		operationId: 'listNotificationDeliveryAttempts',
		summary: 'List the attempts of a notification, newest first',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: notificationDeliveryAttemptSchema,
		isArray: true,
	})
	attempts(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(CHANNEL_ID_PARAM, ParseUUIDPipe) channelId: string,
		@Param(DELIVERY_ID_PARAM, ParseUUIDPipe) deliveryId: string
	): Promise<NotificationDeliveryAttemptDto[]> {
		return this.deliveries.attempts(
			context.organizationId,
			channelId,
			deliveryId
		);
	}

	@Post(`:${DELIVERY_ID_PARAM}/resend`)
	@ApiOperation({
		operationId: 'resendNotificationDelivery',
		summary: 'Queue another attempt of a notification',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: notificationDeliverySchema,
	})
	@Audit({
		action: AuditAction.RESEND,
		targetType: AuditTarget.NOTIFICATION_CHANNEL,
		targetIdFromRequest: (request) => request.params[CHANNEL_ID_PARAM],
	})
	resend(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(CHANNEL_ID_PARAM, ParseUUIDPipe) channelId: string,
		@Param(DELIVERY_ID_PARAM, ParseUUIDPipe) deliveryId: string
	): Promise<NotificationDeliveryDto> {
		return this.deliveries.resend(
			context.organizationId,
			channelId,
			deliveryId
		);
	}
}
