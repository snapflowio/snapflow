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
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { credentialOrigin } from '../../deployment/utils/deployment-origin.util';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type RelocateEnvironmentDto,
	relocateEnvironmentSchema,
} from '../../service/dto/service-action.dto';
import { type EnvironmentDto, environmentSchema } from '../dto/environment.dto';
import { EnvironmentAccessGuard } from '../guards/environment-access.guard';
import { EnvironmentService } from '../services/environment.service';
import { EnvironmentRelocationService } from '../services/environment-relocation.service';

@Controller('environments')
@ApiTags(OpenApiTag.ENVIRONMENTS)
@ApiErrorResponse()
export class EnvironmentRelocationController {
	constructor(
		private readonly relocation: EnvironmentRelocationService,
		private readonly environments: EnvironmentService,
		private readonly envVars: EnvVarAccessService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Post(':environmentId/relocate')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Relocate an environment',
		description:
			'Moves every service of the environment that follows its deploy target to another machine: the given machine, or a new one picked by placement. Each running service is redeployed there.',
		operationId: 'relocateEnvironment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: environmentSchema })
	@UseGuards(EnvironmentAccessGuard)
	@RequiredOrganizationPermissions({
		environments: ['write'],
		services: ['deploy'],
	})
	@Audit({
		action: AuditAction.RELOCATE,
		targetType: AuditTarget.ENVIRONMENT,
		targetIdFromRequest: (request) => request.params.environmentId,
	})
	async relocateEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('environmentId') environmentId: string,
		@Body({ schema: relocateEnvironmentSchema }) input: RelocateEnvironmentDto
	): Promise<EnvironmentDto> {
		const environment = await this.relocation.relocate(
			authContext.organizationId,
			environmentId,
			input.machineId,
			await this.memberAccess.scopeOf(authContext),
			credentialOrigin(authContext.credential)
		);
		return this.envVars.redact(
			authContext,
			await this.environments.detail(environment)
		);
	}
}
