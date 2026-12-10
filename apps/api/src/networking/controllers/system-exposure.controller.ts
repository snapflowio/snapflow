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
	HttpCode,
	HttpStatus,
	Param,
	ParseEnumPipe,
	ParseIntPipe,
	Post,
	Res,
} from '@nestjs/common';
import {
	ApiHeader,
	ApiOperation,
	ApiParam,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import {
	type ExposureDto,
	exposureSchema,
	type RequestSystemExposureDto,
	requestSystemExposureSchema,
} from '../dto/exposure.dto';
import { NetworkingErrorCode } from '../enums/networking-error-code.enum';
import {
	SYSTEM_EXPOSURE_SERVICE,
	type SystemExposureService,
} from '../enums/system-exposure-service.enum';
import { ExposureProvisioningService } from '../services/exposure/exposure-provisioning.service';
import { SystemExposureLeaseService } from '../services/system-exposure/system-exposure-lease.service';

@Controller('sandbox/:sandboxId/exposures')
@ApiTags(OpenApiTag.EXPOSURES)
export class SystemExposureController {
	constructor(
		private readonly exposureProvisioning: ExposureProvisioningService,
		private readonly systemExposureLeases: SystemExposureLeaseService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Post('preview/:port')
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@ApiOperation({
		summary: 'Idempotently ensure the canonical HTTP preview exposure',
		operationId: 'ensurePreviewExposure',
	})
	@ApiParam({
		name: 'port',
		schema: {
			type: 'integer',
			minimum: NETWORKING_LIMITS.minimumPort,
			maximum: NETWORKING_LIMITS.maximumPort,
		},
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: exposureSchema })
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: `The preview hostname is held by another exposure (code ${NetworkingErrorCode.EXPOSURE_NAME_TAKEN}) or the preview is being deleted (code ${NetworkingErrorCode.EXPOSURE_DELETING})`,
	})
	ensurePreviewExposure(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('port', ParseIntPipe) port: number
	): Promise<ExposureDto> {
		return this.exposureProvisioning.ensurePreview(
			authContext.organizationId,
			sandboxId,
			port
		);
	}

	@Post('system/:service/activate')
	@HttpCode(HttpStatus.OK)
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Activate or renew a reserved system exposure lease',
		operationId: 'requestSystemExposure',
	})
	@ApiParam({
		name: 'service',
		enum: SYSTEM_EXPOSURE_SERVICE,
		enumName: 'SystemExposureService',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: exposureSchema })
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	async requestSystemExposure(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('service', new ParseEnumPipe(SYSTEM_EXPOSURE_SERVICE))
		service: SystemExposureService,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: requestSystemExposureSchema })
		input: RequestSystemExposureDto,
		@Res({ passthrough: true }) response: Response
	): Promise<ExposureDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/sandbox/:sandboxId/exposures/system/:service/activate',
				fingerprintInput: { sandboxId, service, ...input },
			},
			async (manager) => {
				const body = await this.systemExposureLeases.request(
					authContext.organizationId,
					sandboxId,
					service,
					input.durationSeconds,
					manager
				);
				return {
					body,
					status: HttpStatus.OK,
					resource: { type: 'exposure', id: body.id },
				};
			}
		);
		if (result.replayed) {
			response.setHeader(CustomHeaders.IDEMPOTENCY_REPLAYED.name, 'true');
		}
		return result.body;
	}
}
