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
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import {
	Audit,
	type AuditContext,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type ExposureCutoverDto,
	exposureCutoverSchema,
	toExposureCutoverDto,
} from '../dto/exposure-cutover.dto';
import { ExposureCutoverService } from '../services/exposure/exposure-cutover.service';

function auditCutover(action: AuditAction): MethodDecorator {
	const context: AuditContext<ExposureCutoverDto> = {
		action,
		targetType: AuditTarget.EDGE_CUTOVER,
		targetIdFromRequest: (request: Request) => request.params.backendId,
		resultMetadata: {
			exposureId: (cutover) => cutover.exposureId,
			edgeId: (cutover) => cutover.edgeId,
			predecessorEdgeId: (cutover) => cutover.predecessorEdgeId,
			state: (cutover) => cutover.state,
		},
	};
	return Audit(context);
}

@Controller('admin/exposure-cutovers')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminExposureCutoverController {
	constructor(private readonly cutovers: ExposureCutoverService) {}

	@Get()
	@ApiOperation({
		summary: 'List acknowledged Edge cutover candidates',
		operationId: 'adminListExposureCutovers',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: exposureCutoverSchema,
		isArray: true,
	})
	async list(): Promise<ExposureCutoverDto[]> {
		const cutovers = await this.cutovers.list();
		return cutovers.map(toExposureCutoverDto);
	}

	@Post(':backendId/begin')
	@ApiOperation({
		summary: 'Begin a version-fenced Edge DNS cutover',
		operationId: 'adminBeginExposureCutover',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: exposureCutoverSchema })
	@auditCutover(AuditAction.START)
	async begin(
		@Param('backendId', ParseUUIDPipe) backendId: string
	): Promise<ExposureCutoverDto> {
		return toExposureCutoverDto(await this.cutovers.begin(backendId));
	}

	@Post(':backendId/verify')
	@ApiOperation({
		summary: 'Verify canary SLOs and activate an Edge cutover',
		operationId: 'adminVerifyExposureCutover',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: exposureCutoverSchema })
	@auditCutover(AuditAction.VERIFY)
	async verify(
		@Param('backendId', ParseUUIDPipe) backendId: string
	): Promise<ExposureCutoverDto> {
		return toExposureCutoverDto(await this.cutovers.verify(backendId));
	}

	@Post(':backendId/rollback')
	@ApiOperation({
		summary: 'Restore the acknowledged predecessor for an Edge cutover',
		operationId: 'adminRollbackExposureCutover',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: exposureCutoverSchema })
	@auditCutover(AuditAction.ROLLBACK)
	async rollback(
		@Param('backendId', ParseUUIDPipe) backendId: string
	): Promise<ExposureCutoverDto> {
		return toExposureCutoverDto(await this.cutovers.rollback(backendId));
	}
}
