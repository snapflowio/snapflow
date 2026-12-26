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
	HttpStatus,
	Param,
	Put,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import {
	type SetSandboxEnvironmentDto,
	setSandboxEnvironmentSchema,
} from '../dto/sandbox-environment.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxEnvironmentService } from '../services/core/sandbox-environment.service';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxEnvironmentController {
	constructor(private readonly environments: SandboxEnvironmentService) {}

	@Put(':sandboxIdOrName/environment')
	@ApiOperation({
		summary: 'Move a sandbox into, between or out of environments',
		description:
			'Changes the environment of the sandbox and whether it joins the private network of that environment. A running sandbox keeps running on its machine. Costs count towards the new project from now on. SSH access that was issued before a move into another environment ends.',
		operationId: 'setSandboxEnvironment',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: sandboxSchema })
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			body: ({ body }: TypedRequest<SetSandboxEnvironmentDto>) => body,
		},
	})
	async setSandboxEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Body({ schema: setSandboxEnvironmentSchema })
		input: SetSandboxEnvironmentDto
	): Promise<SandboxDto> {
		return toSandboxDto(
			await this.environments.set(authContext, sandboxIdOrName, input)
		);
	}
}
