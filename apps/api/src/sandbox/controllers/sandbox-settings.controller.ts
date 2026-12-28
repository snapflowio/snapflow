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
	Headers,
	HttpStatus,
	Param,
	Post,
	Put,
	UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { WorkloadActivityService } from '../../workload/services/runtime/workload-activity.service';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import {
	type SandboxLabelsDto,
	sandboxLabelsSchema,
} from '../dto/sandbox-labels.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxService } from '../services/core/sandbox.service';
import { SandboxSettingsService } from '../services/core/sandbox-settings.service';
import { SshAccessService } from '../services/ssh/ssh-access.service';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxSettingsController {
	constructor(
		private readonly sandboxService: SandboxService,
		private readonly settings: SandboxSettingsService,
		private readonly activity: WorkloadActivityService,
		private readonly sshAccesses: SshAccessService
	) {}

	@Put(':sandboxIdOrName/labels')
	@ApiOperation({
		summary: 'Replace sandbox labels',
		operationId: 'replaceLabels',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Labels have been successfully replaced',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.REPLACE_LABELS,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			body: (req: TypedRequest<SandboxLabelsDto>) => ({
				labels: req.body?.labels,
			}),
		},
	})
	async replaceLabels(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Body({ schema: sandboxLabelsSchema }) labelsDto: SandboxLabelsDto
	): Promise<SandboxDto> {
		const sandbox = await this.settings.replaceLabels(
			sandboxIdOrName,
			labelsDto.labels,
			authContext.organizationId
		);
		return toSandboxDto(sandbox);
	}

	@Post(':sandboxId/last-activity')
	@ApiOperation({
		summary: 'Update sandbox last activity',
		operationId: 'updateLastActivity',
	})
	@ApiParam({
		name: 'sandboxId',
		description: 'ID of the sandbox',
		type: 'string',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Last activity has been updated',
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	async updateLastActivity(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string
	): Promise<void> {
		const sandbox = await this.sandboxService.getAccessScope(
			sandboxId,
			authContext.organizationId
		);
		await this.activity.updateLastActivityAt(sandbox.id, new Date());
	}

	@Delete(':sandboxIdOrName/ssh-access')
	@ApiOperation({
		summary: 'Revoke SSH access for sandbox',
		operationId: 'revokeSshAccess',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiHeader(CustomHeaders.SSH_ACCESS_TOKEN)
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'SSH access has been revoked',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.REVOKE_SSH_ACCESS,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			headers: (req) => ({
				revokesAllAccess: !req.header(CustomHeaders.SSH_ACCESS_TOKEN.name),
			}),
		},
	})
	async revokeSshAccess(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Headers(CustomHeaders.SSH_ACCESS_TOKEN.name) token?: string
	): Promise<SandboxDto> {
		const sandbox = await this.sshAccesses.revoke(
			sandboxIdOrName,
			token,
			authContext.organizationId
		);
		return toSandboxDto(sandbox);
	}
}
