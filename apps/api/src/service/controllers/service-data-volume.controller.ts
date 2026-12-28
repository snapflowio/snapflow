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
import { credentialOrigin } from '../../deployment/utils/deployment-origin.util';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ApiVolumePaymentRequiredResponse } from '../../volume/decorators/api-volume-payment-required-response.decorator';
import {
	type GrowServiceDataVolumeDto,
	growServiceDataVolumeSchema,
	type ServiceDataVolumeDto,
	type ServiceDataVolumeGrowthDto,
	serviceDataVolumeGrowthSchema,
	serviceDataVolumeSchema,
	toServiceDataVolumeDto,
	toServiceDataVolumeGrowthDto,
} from '../dto/service-data-volume.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceDataGrowthService } from '../services/data/service-data-growth.service';
import { ServiceDataVolumeService } from '../services/data/service-data-volume.service';
import { ServiceService } from '../services/service.service';

@Controller('services')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceDataVolumeController {
	constructor(
		private readonly services: ServiceService,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly growth: ServiceDataGrowthService
	) {}

	@Get(':serviceId/data-volume')
	@ApiOperation({
		summary: 'Get the data volume of a service',
		description:
			'Returns the volume that holds the data of the service, readable with the access to the service alone.',
		operationId: 'getServiceDataVolume',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceDataVolumeSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async getServiceDataVolume(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceDataVolumeDto> {
		const service = await this.services.findOne(
			authContext.organizationId,
			serviceId
		);
		return toServiceDataVolumeDto(await this.dataVolumes.current(service));
	}

	@Post(':serviceId/data-volume/grow')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Grow the data volume of a service',
		description:
			'Checks the free disk and the balance, then queues a deployment that stops the service, grows its data volume and starts the deployed version again. A failed growth keeps the old size. Before the first deployment this sets the size of the volume.',
		operationId: 'growServiceDataVolume',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceDataVolumeGrowthSchema,
	})
	@ApiVolumePaymentRequiredResponse()
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write', 'deploy'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	async growServiceDataVolume(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: growServiceDataVolumeSchema })
		{ sizeGiB }: GrowServiceDataVolumeDto
	): Promise<ServiceDataVolumeGrowthDto> {
		return toServiceDataVolumeGrowthDto(
			await this.growth.grow(
				authContext.organizationId,
				serviceId,
				sizeGiB,
				credentialOrigin(authContext.credential)
			)
		);
	}
}
