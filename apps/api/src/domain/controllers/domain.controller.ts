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
	Get,
	HttpStatus,
	Param,
	Patch,
	Post,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { ServiceAccessGuard } from '../../service/guards/service-access.guard';
import {
	type CreateDomainDto,
	createDomainSchema,
	type DomainDto,
	type DomainPageDto,
	type DomainValidationDto,
	domainPageSchema,
	domainSchema,
	domainValidationSchema,
	type GeneratedDomainDto,
	generatedDomainSchema,
	type UpdateDomainDto,
	updateDomainSchema,
} from '../dto/domain.dto';
import { DomainAccessGuard } from '../guards/domain-access.guard';
import { DomainService } from '../services/domain.service';

@Controller()
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class DomainController {
	constructor(
		private readonly domains: DomainService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Get('domains')
	@ApiOperation({
		summary: 'List domains',
		description:
			'Lists the domains of every service in the organization, newest first.',
		operationId: 'listDomains',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: domainPageSchema })
	@RequiredOrganizationPermissions({ domains: ['read'] })
	async listDomains(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<DomainPageDto> {
		return this.domains.list(
			authContext.organizationId,
			query,
			await this.memberAccess.scopedServiceIds(authContext)
		);
	}

	@Get('services/:serviceId/domains')
	@ApiOperation({
		summary: 'List the domains of a service',
		operationId: 'listServiceDomains',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: domainSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ domains: ['read'] })
	listServiceDomains(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<DomainDto[]> {
		return this.domains.listForService(authContext.organizationId, serviceId);
	}

	@Post('services/:serviceId/domains')
	@ApiOperation({
		summary: 'Create a domain',
		description:
			'Routes a host and path to a container port of the service through the Snapflow edge; it applies to the running version right away. Hosts on the platform domain must be generated for the service; other hosts need DNS records before they serve traffic. A request body can be at most 1 GiB.',
		operationId: 'createServiceDomain',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: domainSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ domains: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.DOMAIN,
		targetIdFromResult: (result: DomainDto) => result.id,
	})
	createServiceDomain(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createDomainSchema }) input: CreateDomainDto
	): Promise<DomainDto> {
		return this.domains.create(authContext.organizationId, serviceId, input);
	}

	@Post('services/:serviceId/domains/generate')
	@ApiOperation({
		summary: 'Generate a host',
		description:
			'Returns a free host on the platform domain for the service; save it as a domain to route it.',
		operationId: 'generateServiceDomain',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: generatedDomainSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ domains: ['write'] })
	async generateServiceDomain(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<GeneratedDomainDto> {
		return {
			host: await this.domains.generate(authContext.organizationId, serviceId),
		};
	}

	@Get('domains/:domainId')
	@ApiOperation({ summary: 'Get a domain', operationId: 'getDomain' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: domainSchema })
	@UseGuards(DomainAccessGuard)
	@RequiredOrganizationPermissions({ domains: ['read'] })
	getDomain(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('domainId') domainId: string
	): Promise<DomainDto> {
		return this.domains.findOne(authContext.organizationId, domainId);
	}

	@Patch('domains/:domainId')
	@ApiOperation({ summary: 'Update a domain', operationId: 'updateDomain' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: domainSchema })
	@UseGuards(DomainAccessGuard)
	@RequiredOrganizationPermissions({ domains: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.DOMAIN,
		targetIdFromRequest: (request) => request.params.domainId,
	})
	updateDomain(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('domainId') domainId: string,
		@Body({ schema: updateDomainSchema }) input: UpdateDomainDto
	): Promise<DomainDto> {
		return this.domains.update(authContext.organizationId, domainId, input);
	}

	@Delete('domains/:domainId')
	@ApiOperation({ summary: 'Delete a domain', operationId: 'deleteDomain' })
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Domain deleted',
	})
	@UseGuards(DomainAccessGuard)
	@RequiredOrganizationPermissions({ domains: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.DOMAIN,
		targetIdFromRequest: (request) => request.params.domainId,
	})
	deleteDomain(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('domainId') domainId: string
	): Promise<void> {
		return this.domains.remove(authContext.organizationId, domainId);
	}

	@Post('domains/:domainId/validate')
	@ApiOperation({
		summary: 'Validate a domain',
		description:
			'Checks the ownership record and the certificate of the domain now instead of waiting for the next periodic check.',
		operationId: 'validateDomain',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: domainValidationSchema,
	})
	@UseGuards(DomainAccessGuard)
	@RequiredOrganizationPermissions({ domains: ['read'] })
	@ThrottlerScope(RateLimitThrottler.DOMAIN_VALIDATION)
	validateDomain(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('domainId') domainId: string
	): Promise<DomainValidationDto> {
		return this.domains.validate(authContext.organizationId, domainId);
	}
}
