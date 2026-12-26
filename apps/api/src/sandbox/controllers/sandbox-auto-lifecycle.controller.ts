/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { sandboxIntervalParam } from '../dto/fields/interval.field';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxSettingsService } from '../services/core/sandbox-settings.service';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxAutoLifecycleController {
	constructor(private readonly settings: SandboxSettingsService) {}

	@Post(':sandboxIdOrName/autostop/:interval')
	@ApiOperation({
		summary: 'Set sandbox auto-stop interval',
		operationId: 'setAutostopInterval',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiParam({
		name: 'interval',
		description: 'Auto-stop interval in minutes (0 to disable)',
		type: 'integer',
		format: 'int32',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Auto-stop interval has been set',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.SET_AUTO_STOP_INTERVAL,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			params: (req) => ({
				interval: req.params.interval,
			}),
		},
	})
	async setAutostopInterval(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Param('interval', { schema: sandboxIntervalParam }) interval: number
	): Promise<SandboxDto> {
		const sandbox = await this.settings.setAutostopInterval(
			sandboxIdOrName,
			interval,
			authContext.organizationId
		);
		return toSandboxDto(sandbox);
	}

	@Post(':sandboxIdOrName/autoarchive/:interval')
	@ApiOperation({
		summary: 'Set sandbox auto-archive interval',
		operationId: 'setAutoArchiveInterval',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiParam({
		name: 'interval',
		description:
			"Minutes the sandbox stays stopped on its machine before it is archived; 0 uses the organization's archiveAfterStoppedDays",
		type: 'integer',
		format: 'int32',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Auto-archive interval has been set',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.SET_AUTO_ARCHIVE_INTERVAL,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			params: (req) => ({
				interval: req.params.interval,
			}),
		},
	})
	async setAutoArchiveInterval(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Param('interval', { schema: sandboxIntervalParam }) interval: number
	): Promise<SandboxDto> {
		const sandbox = await this.settings.setAutoArchiveInterval(
			sandboxIdOrName,
			interval,
			authContext.organizationId
		);
		return toSandboxDto(sandbox);
	}

	@Post(':sandboxIdOrName/autodelete/:interval')
	@ApiOperation({
		summary: 'Set sandbox auto-delete interval',
		operationId: 'setAutoDeleteInterval',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiParam({
		name: 'interval',
		description:
			'Auto-delete interval in minutes (negative value means disabled, 0 means delete immediately upon stopping)',
		type: 'integer',
		format: 'int32',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Auto-delete interval has been set',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.SET_AUTO_DELETE_INTERVAL,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			params: (req) => ({
				interval: req.params.interval,
			}),
		},
	})
	async setAutoDeleteInterval(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Param('interval', { schema: sandboxIntervalParam }) interval: number
	): Promise<SandboxDto> {
		const sandbox = await this.settings.setAutoDeleteInterval(
			sandboxIdOrName,
			interval,
			authContext.organizationId
		);
		return toSandboxDto(sandbox);
	}
}
