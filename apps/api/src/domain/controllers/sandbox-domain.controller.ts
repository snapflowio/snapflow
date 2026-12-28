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
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SandboxAccessGuard } from '../../sandbox/guards/sandbox-access.guard';
import {
	type CreateDomainDto,
	createDomainSchema,
	type DomainDto,
	domainSchema,
} from '../dto/domain.dto';
import { DomainService } from '../services/domain.service';

@Controller('sandbox/:sandboxId/domains')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
@UseGuards(SandboxAccessGuard)
export class SandboxDomainController {
	constructor(private readonly domains: DomainService) {}

	@Get()
	@ApiOperation({
		summary: 'List the custom domains of a sandbox',
		operationId: 'listSandboxDomains',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: domainSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ domains: ['read'] })
	listSandboxDomains(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string
	): Promise<DomainDto[]> {
		return this.domains.listForSandbox(authContext.organizationId, sandboxId);
	}

	@Post()
	@ApiOperation({
		summary: 'Add a custom domain to a sandbox',
		description:
			'Routes a host and path on a domain you own to a port of the sandbox, without sign-in. It serves traffic once the DNS records are published; change, validate or delete it through the domain endpoints.',
		operationId: 'createSandboxDomain',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: domainSchema })
	@RequiredOrganizationPermissions({
		domains: ['write'],
		sandboxes: ['write'],
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.DOMAIN,
		targetIdFromResult: (result: DomainDto) => result.id,
	})
	createSandboxDomain(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Body({ schema: createDomainSchema }) input: CreateDomainDto
	): Promise<DomainDto> {
		return this.domains.createForSandbox(
			authContext.organizationId,
			sandboxId,
			input
		);
	}
}
