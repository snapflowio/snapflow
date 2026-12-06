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
	Headers,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Put,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateExposureDto,
	createExposureSchema,
	type ExposureDto,
	exposureSchema,
	type UpdateExposureDto,
	updateExposureSchema,
} from '../dto/exposure.dto';
import { ExposureService } from '../services/exposure/exposure.service';
import { ExposureProvisioningService } from '../services/exposure/exposure-provisioning.service';

@Controller('sandbox/:sandboxId/exposures')
@ApiTags(OpenApiTag.EXPOSURES)
export class ExposureController {
	constructor(
		private readonly exposureService: ExposureService,
		private readonly exposureProvisioning: ExposureProvisioningService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@ApiOperation({
		summary: 'Create a canonical sandbox exposure',
		operationId: 'createSandboxExposure',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: exposureSchema })
	async create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createExposureSchema }) input: CreateExposureDto,
		@Res({ passthrough: true }) response: Response
	): Promise<ExposureDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/sandbox/:sandboxId/exposures',
				fingerprintInput: { sandboxId, ...input },
			},
			async (manager) => {
				const body = await this.exposureProvisioning.create(
					authContext.organizationId,
					sandboxId,
					input,
					manager
				);
				return {
					body,
					status: HttpStatus.CREATED,
					resource: { type: 'exposure', id: body.id },
				};
			}
		);
		if (result.replayed) {
			response.setHeader(CustomHeaders.IDEMPOTENCY_REPLAYED.name, 'true');
		}
		return result.body;
	}

	@Get()
	@ApiOperation({
		summary: 'List canonical sandbox exposures',
		operationId: 'listSandboxExposures',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: exposureSchema,
		isArray: true,
	})
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	findAll(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string
	): Promise<ExposureDto[]> {
		return this.exposureService.findAll(authContext.organizationId, sandboxId);
	}

	@Get(':exposureId')
	@ApiOperation({
		summary: 'Get a canonical sandbox exposure',
		operationId: 'getSandboxExposure',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: exposureSchema })
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	findOne(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string
	): Promise<ExposureDto> {
		return this.exposureService.findOne(
			authContext.organizationId,
			sandboxId,
			exposureId
		);
	}

	@Put(':exposureId')
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@ApiOperation({
		summary: 'Replace mutable canonical sandbox exposure settings',
		operationId: 'updateSandboxExposure',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: exposureSchema })
	update(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string,
		@Body({ schema: updateExposureSchema }) input: UpdateExposureDto
	): Promise<ExposureDto> {
		return this.exposureService.update(
			authContext.organizationId,
			sandboxId,
			exposureId,
			input
		);
	}

	@Delete(':exposureId')
	@HttpCode(HttpStatus.ACCEPTED)
	@RequiredOrganizationPermissions({ sandboxes: ['delete'] })
	@ApiOperation({
		summary: 'Request deletion of a canonical sandbox exposure',
		operationId: 'deleteSandboxExposure',
	})
	@ApiResponse({ status: HttpStatus.ACCEPTED })
	remove(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string
	): Promise<void> {
		return this.exposureService.remove(
			authContext.organizationId,
			sandboxId,
			exposureId
		);
	}
}
