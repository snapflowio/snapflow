/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get, HttpStatus, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { ComposeAccessGuard } from '../../compose/guards/compose-access.guard';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type ComposeDatabaseDto,
	composeDatabaseSchema,
} from '../dto/database-target.dto';
import { ComposeDatabaseTargetProvider } from '../services/compose-database-target.provider';

@Controller('compose/:composeId/databases')
@ApiTags(OpenApiTag.BACKUPS)
@ApiErrorResponse()
@UseGuards(ComposeAccessGuard)
export class ComposeDatabaseController {
	constructor(private readonly databases: ComposeDatabaseTargetProvider) {}

	@Get()
	@ApiOperation({
		summary: 'List the databases of a Compose project',
		description:
			'Lists the deployed Compose services whose image is a PostgreSQL, MySQL, MariaDB or MongoDB server. The list is empty before the first deployment.',
		operationId: 'listComposeDatabases',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: composeDatabaseSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ backups: ['read'] })
	listComposeDatabases(
		@Param('composeId') composeId: string
	): Promise<ComposeDatabaseDto[]> {
		return this.databases.list(composeId);
	}
}
