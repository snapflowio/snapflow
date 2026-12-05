/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get, HttpStatus, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type AuditLogPageDto,
	auditLogPageSchema,
	toAuditLogDto,
} from '../dto/audit-log.dto';
import {
	type ListAuditLogsQueryDto,
	listAuditLogsQuerySchema,
} from '../dto/list-audit-logs-query.dto';
import { AuditService } from '../services/audit.service';

@Controller('audit')
@ApiTags(OpenApiTag.AUDIT_LOGS)
@ApiBearerAuth()
export class AuditController {
	constructor(private readonly auditService: AuditService) {}

	@Get()
	@ApiOperation({
		summary: 'Get audit logs of the active organization',
		operationId: 'getAuditLogs',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Paginated list of the active organization audit logs',
		schema: auditLogPageSchema,
	})
	@RequiredOrganizationPermissions({ audit_logs: ['read'] })
	async getLogs(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listAuditLogsQuerySchema }) query: ListAuditLogsQueryDto
	): Promise<AuditLogPageDto> {
		const result = await this.auditService.getOrganizationLogs(
			authContext.organizationId,
			query.limit,
			{
				from: query.from,
				to: query.to,
			},
			query.cursor
		);
		return {
			...result,
			items: result.items.map(toAuditLogDto),
		};
	}
}
