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
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { AllProjectsAccessGuard } from '../../organization/guards/all-projects-access.guard';
import {
	type CreateNotificationChannelDto,
	createNotificationChannelSchema,
	type NotificationChannelDto,
	notificationChannelSchema,
	type UpdateNotificationChannelDto,
	updateNotificationChannelSchema,
} from '../dto/notification-channel.dto';
import { NotificationChannelService } from '../services/notification-channel.service';

const CHANNEL_ID_PARAM = 'channelId';

function channelIdOf(request: Request): string | string[] | undefined {
	return request.params[CHANNEL_ID_PARAM];
}

function channelAuditBody(
	request: TypedRequest<Partial<CreateNotificationChannelDto>>
) {
	return { name: request.body.name, type: request.body.channel?.type };
}

@Controller('notification-channels')
@ApiTags(OpenApiTag.NOTIFICATION_CHANNELS)
export class NotificationChannelController {
	constructor(private readonly channels: NotificationChannelService) {}

	@Get()
	@ApiOperation({
		operationId: 'listNotificationChannels',
		summary: 'List notification channels, newest first',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: notificationChannelSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ notifications: ['read'] })
	list(
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<NotificationChannelDto[]> {
		return this.channels.list(context);
	}

	@Post()
	@ApiOperation({
		operationId: 'createNotificationChannel',
		summary: 'Create a notification channel',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: notificationChannelSchema,
	})
	@RequiredOrganizationPermissions({ notifications: ['write'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.NOTIFICATION_CHANNEL,
		targetIdFromResult: (result: NotificationChannelDto) => result.id,
		requestMetadata: { body: channelAuditBody },
	})
	create(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Body({ schema: createNotificationChannelSchema })
		input: CreateNotificationChannelDto
	): Promise<NotificationChannelDto> {
		return this.channels.create(context.organizationId, input);
	}

	@Patch(`:${CHANNEL_ID_PARAM}`)
	@ApiOperation({
		operationId: 'updateNotificationChannel',
		summary: 'Update a notification channel, its settings or its events',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: notificationChannelSchema,
	})
	@RequiredOrganizationPermissions({ notifications: ['write'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.NOTIFICATION_CHANNEL,
		targetIdFromRequest: channelIdOf,
		requestMetadata: { body: channelAuditBody },
	})
	update(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(CHANNEL_ID_PARAM, ParseUUIDPipe) channelId: string,
		@Body({ schema: updateNotificationChannelSchema })
		input: UpdateNotificationChannelDto
	): Promise<NotificationChannelDto> {
		return this.channels.update(context.organizationId, channelId, input);
	}

	@Delete(`:${CHANNEL_ID_PARAM}`)
	@ApiOperation({
		operationId: 'deleteNotificationChannel',
		summary: 'Delete a notification channel and its pending notifications',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequiredOrganizationPermissions({ notifications: ['delete'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.NOTIFICATION_CHANNEL,
		targetIdFromRequest: channelIdOf,
	})
	delete(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(CHANNEL_ID_PARAM, ParseUUIDPipe) channelId: string
	): Promise<void> {
		return this.channels.remove(context.organizationId, channelId);
	}

	@Post(`:${CHANNEL_ID_PARAM}/test`)
	@ApiOperation({
		operationId: 'testNotificationChannel',
		summary: 'Send a test notification through the channel and wait for it',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequiredOrganizationPermissions({ notifications: ['write'] })
	@UseGuards(AllProjectsAccessGuard)
	@Audit({
		action: AuditAction.SEND_TEST,
		targetType: AuditTarget.NOTIFICATION_CHANNEL,
		targetIdFromRequest: channelIdOf,
	})
	test(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param(CHANNEL_ID_PARAM, ParseUUIDPipe) channelId: string
	): Promise<void> {
		return this.channels.test(context.organizationId, channelId);
	}
}
