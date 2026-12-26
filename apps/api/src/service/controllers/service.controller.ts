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
	Post,
	Put,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { credentialOrigin } from '../../deployment/utils/deployment-origin.util';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { type TagDto, tagSchema } from '../../tag/dto/tag.dto';
import {
	type DeleteServiceQueryDto,
	deleteServiceQuerySchema,
	type MoveServiceDto,
	moveServiceSchema,
	type ServiceDto,
	serviceSchema,
	toServiceDto,
} from '../dto/service.dto';
import {
	type ServiceChangesDto,
	serviceChangesSchema,
} from '../dto/service-changes.dto';
import {
	type ListServicesQueryDto,
	listServicesQuerySchema,
	type ServicePageDto,
	servicePageSchema,
} from '../dto/service-list.dto';
import {
	type ReplaceServiceTagsDto,
	replaceServiceTagsSchema,
} from '../dto/service-tag.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceActionService } from '../services/actions/service-action.service';
import { ServiceDeletionService } from '../services/actions/service-deletion.service';
import { ServiceConfigurationService } from '../services/configuration/service-configuration.service';
import { ServiceTagService } from '../services/configuration/service-tag.service';
import { ServiceService } from '../services/service.service';
import { ServiceListingService } from '../services/service-listing.service';

@Controller('services')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceController {
	constructor(
		private readonly services: ServiceService,
		private readonly actions: ServiceActionService,
		private readonly listing: ServiceListingService,
		private readonly tags: ServiceTagService,
		private readonly configurations: ServiceConfigurationService,
		private readonly deletion: ServiceDeletionService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List services',
		description:
			'Lists the services of the organization with their tags and domains, newest first, optionally of one environment and filtered.',
		operationId: 'listServices',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: servicePageSchema })
	@RequiredOrganizationPermissions({ services: ['read'] })
	async listServices(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listServicesQuerySchema }) query: ListServicesQueryDto
	): Promise<ServicePageDto> {
		return this.listing.list(
			authContext.organizationId,
			query,
			await this.memberAccess.scopedServiceIds(authContext)
		);
	}

	@Get(':serviceId')
	@ApiOperation({ summary: 'Get a service', operationId: 'getService' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async getService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceDto> {
		return toServiceDto(
			await this.services.findOne(authContext.organizationId, serviceId)
		);
	}

	@Get(':serviceId/changes')
	@ApiOperation({
		summary: 'List undeployed changes',
		description:
			'Lists what differs between the saved configuration and the one the running version was deployed with. Variables are listed by name, never with their values.',
		operationId: 'getServiceChanges',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceChangesSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	getServiceChanges(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceChangesDto> {
		return this.configurations.changes(authContext.organizationId, serviceId);
	}

	@Put(':serviceId/tags')
	@ApiOperation({
		summary: 'Replace the tags of a service',
		operationId: 'replaceServiceTags',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: tagSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	replaceServiceTags(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: replaceServiceTagsSchema }) input: ReplaceServiceTagsDto
	): Promise<TagDto[]> {
		return this.tags.replace(
			authContext.organizationId,
			serviceId,
			input.tagIds
		);
	}

	@Post(':serviceId/move')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Move a service',
		description:
			'Moves the service to another environment of the organization. The service keeps its name, app name, domains and data. A running service whose new environment uses another machine is redeployed there in its current version, with its data.',
		operationId: 'moveService',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({
		services: ['write'],
		environments: ['read'],
	})
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	async moveService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: moveServiceSchema }) input: MoveServiceDto
	): Promise<ServiceDto> {
		return toServiceDto(
			await this.actions.move(
				authContext.organizationId,
				serviceId,
				input.environmentId,
				authContext.userId,
				await this.memberAccess.scopeOf(authContext),
				credentialOrigin(authContext.credential)
			)
		);
	}

	@Delete(':serviceId')
	@ApiOperation({
		summary: 'Delete a service',
		description:
			'Stops and removes the service with its workloads, domains and deployments. The data volume is kept as a detached volume unless deleteVolumes is set, and the files of its backups stay in their destinations unless deleteBackupFiles is set.',
		operationId: 'deleteService',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Service deleted',
	})
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	deleteService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Query({ schema: deleteServiceQuerySchema }) query: DeleteServiceQueryDto
	): Promise<void> {
		return this.deletion.remove(authContext.organizationId, serviceId, query);
	}
}
