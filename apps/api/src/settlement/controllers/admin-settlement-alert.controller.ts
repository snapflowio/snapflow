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
	Get,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type AcknowledgeSettlementAlertDto,
	acknowledgeSettlementAlertSchema,
	type ListSettlementAlertsQueryDto,
	listSettlementAlertsQuerySchema,
	type SettlementAlertDto,
	type SettlementAlertPageDto,
	settlementAlertPageSchema,
	settlementAlertSchema,
} from '../dto/alerts/settlement-alert.dto';
import { SettlementAlertService } from '../services/alerts/settlement-alert.service';

@Controller('admin/settlement-alerts')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminSettlementAlertController {
	constructor(private readonly alerts: SettlementAlertService) {}

	@Get()
	@ApiOperation({
		summary: 'List the alerts raised for staff, newest first',
		operationId: 'adminListSettlementAlerts',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: settlementAlertPageSchema,
	})
	list(
		@Query({ schema: listSettlementAlertsQuerySchema })
		query: ListSettlementAlertsQueryDto
	): Promise<SettlementAlertPageDto> {
		return this.alerts.list(query);
	}

	@Post(':alertId/acknowledge')
	@ApiOperation({
		summary:
			'Acknowledge a firing alert so it stops paging; an alert that is already closed is returned unchanged',
		operationId: 'adminAcknowledgeSettlementAlert',
	})
	@ApiParam({ name: 'alertId', description: 'Alert ID' })
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: settlementAlertSchema,
	})
	@Audit({
		action: AuditAction.ACKNOWLEDGE_SETTLEMENT_ALERT,
		targetType: AuditTarget.SETTLEMENT_ALERT,
		targetIdFromRequest: (request: Request) => request.params.alertId,
	})
	acknowledge(
		@Param('alertId', ParseUUIDPipe) alertId: string,
		@Body({ schema: acknowledgeSettlementAlertSchema })
		input: AcknowledgeSettlementAlertDto,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SettlementAlertDto> {
		return this.alerts.acknowledge(alertId, input, context.userId);
	}
}
