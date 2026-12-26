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
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type DeploymentDto,
	deploymentSchema,
	toDeploymentDto,
} from '../../deployment/dto/deployment.dto';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ServiceAccessGuard } from '../../service/guards/service-access.guard';
import {
	type RestoreServiceVolumeDto,
	restoreServiceVolumeSchema,
} from '../dto/volume-archive.dto';
import { VolumeRestoreService } from '../services/volume-restore.service';

@Controller('services/:serviceId/restore-volume')
@ApiTags(OpenApiTag.BACKUPS)
@ApiErrorResponse()
export class VolumeRestoreController {
	constructor(private readonly restores: VolumeRestoreService) {}

	@Post()
	@ApiOperation({
		summary: 'Restore a volume from a destination',
		description:
			'Replaces a volume of the service with a volume backup from a destination, also after the service that made it was deleted. The containers stop during the swap. The data of a database brings the passwords it was saved with.',
		operationId: 'restoreServiceVolume',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: deploymentSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({
		backups: ['restore'],
		destinations: ['read'],
	})
	@Audit({
		action: AuditAction.RESTORE,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
		requestMetadata: {
			destinationId: (request) => request.body.destinationId,
			file: (request) => request.body.file,
			volumeName: (request) => request.body.volumeName,
		},
	})
	async restoreServiceVolume(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: restoreServiceVolumeSchema })
		input: RestoreServiceVolumeDto
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.restores.restore(authContext, serviceId, input)
		);
	}
}
