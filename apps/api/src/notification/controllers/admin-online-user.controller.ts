/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type OnlineUsersDto,
	onlineUsersSchema,
} from '../dto/online-users.dto';
import { NotificationGateway } from '../gateways/notification.gateway';

@Controller('admin/online-users')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminOnlineUserController {
	constructor(private readonly gateway: NotificationGateway) {}

	@Get()
	@ApiOperation({
		summary: 'List the users who have the dashboard open',
		operationId: 'adminListOnlineUsers',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: onlineUsersSchema })
	async list(): Promise<OnlineUsersDto> {
		return { userIds: await this.gateway.onlineUserIds() };
	}
}
