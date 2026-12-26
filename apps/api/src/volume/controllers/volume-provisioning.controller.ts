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
	Headers,
	HttpStatus,
	Param,
	Post,
	Res,
	UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Response } from 'express';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ApiVolumePaymentRequiredResponse } from '../decorators/api-volume-payment-required-response.decorator';
import {
	type CreateVolumeDto,
	createVolumeSchema,
} from '../dto/create-volume.dto';
import { toVolumeDto, type VolumeDto, volumeSchema } from '../dto/volume.dto';
import { VolumeAccessGuard } from '../guards/volume-access.guard';
import { VolumeOperationService } from '../services/volume-operation.service';
import { VolumeProvisioningService } from '../services/volume-provisioning.service';

@Controller('volumes')
@ApiTags(OpenApiTag.VOLUMES)
@ApiErrorResponse()
export class VolumeProvisioningController {
	constructor(
		private readonly volumeProvisioning: VolumeProvisioningService,
		private readonly volumeOperations: VolumeOperationService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Create a new volume',
		description:
			'Creates a persistent volume and returns it immediately. Mount it in a sandbox once its state is ready.',
		operationId: 'createVolume',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'The volume has been successfully created.',
		schema: volumeSchema,
	})
	@RequiredOrganizationPermissions({ volumes: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.VOLUME,
		targetIdFromResult: (result: VolumeDto) => result?.id,
		requestMetadata: {
			body: (req: TypedRequest<CreateVolumeDto>) => ({
				name: req.body?.name,
			}),
		},
	})
	async createVolume(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createVolumeSchema }) createVolumeDto: CreateVolumeDto,
		@Res({ passthrough: true }) response: Response
	): Promise<VolumeDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/volumes',
				fingerprintInput: createVolumeDto,
			},
			async (manager) => {
				const volume = await this.volumeProvisioning.create(
					authContext.organizationId,
					createVolumeDto,
					manager
				);
				return {
					body: toVolumeDto(volume),
					status: HttpStatus.OK,
					resource: { type: 'volume', id: volume.id },
				};
			}
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}

	@Post(':volumeId/restore')
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Restore a detached volume from its latest portable backup',
		operationId: 'restoreVolume',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: volumeSchema })
	@ApiVolumePaymentRequiredResponse()
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: 'The volume is attached or has no completed portable backup',
	})
	@UseGuards(VolumeAccessGuard)
	@RequiredOrganizationPermissions({ volumes: ['write'] })
	@Audit({
		action: AuditAction.RECOVER,
		targetType: AuditTarget.VOLUME,
		targetIdFromRequest: (req) => req.params.volumeId,
	})
	async restoreVolume(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeId') volumeId: string,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Res({ passthrough: true }) response: Response
	): Promise<VolumeDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/volumes/:volumeId/restore',
				fingerprintInput: { volumeId },
			},
			async (manager) => ({
				body: toVolumeDto(
					await this.volumeOperations.restore(volumeId, manager)
				),
				status: HttpStatus.OK,
				resource: { type: AuditTarget.VOLUME, id: volumeId },
			})
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}
}
