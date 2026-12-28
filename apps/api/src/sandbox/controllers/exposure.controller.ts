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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Put,
	Res,
	UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request, Response } from 'express';
import {
	Audit,
	type AuditContext,
} from '../../audit/decorators/audit.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import {
	type CreateExposureDto,
	createExposureSchema,
	type ExposureDto,
	exposureSchema,
	type UpdateExposureDto,
	updateExposureSchema,
} from '../../networking/dto/exposure.dto';
import { ExposureService } from '../../networking/services/exposure/exposure.service';
import { ExposureProvisioningService } from '../../networking/services/exposure/exposure-provisioning.service';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxService } from '../services/core/sandbox.service';

const exposureIdFromRequest = (request: Request) => request.params.exposureId;

const exposedSandbox = {
	sandboxId: (request: Request) => request.params.sandboxId,
} satisfies AuditContext['requestMetadata'];

const exposedPort = {
	exposure: ({ name, targetPort, visibility }: ExposureDto) => ({
		name,
		targetPort,
		visibility,
	}),
} satisfies AuditContext<ExposureDto>['resultMetadata'];

@Controller('sandbox/:sandboxId/exposures')
@ApiTags(OpenApiTag.EXPOSURES)
@UseGuards(SandboxAccessGuard)
export class ExposureController {
	constructor(
		private readonly sandboxes: SandboxService,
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
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.EXPOSURE,
		targetIdFromResult: (result: ExposureDto) => result.id,
		requestMetadata: exposedSandbox,
		resultMetadata: exposedPort,
	})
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
					await this.sandboxes.resolveWorkloadId(
						sandboxId,
						authContext.organizationId
					),
					input,
					manager
				);
				return {
					body,
					status: HttpStatus.CREATED,
					resource: { type: AuditTarget.EXPOSURE, id: body.id },
				};
			}
		);
		markIdempotentReplay(response, result.replayed);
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
	async findAll(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string
	): Promise<ExposureDto[]> {
		return this.exposureService.findAll(
			authContext.organizationId,
			await this.sandboxes.resolveWorkloadId(
				sandboxId,
				authContext.organizationId
			)
		);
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
	async findOne(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string
	): Promise<ExposureDto> {
		return this.exposureService.findOne(
			authContext.organizationId,
			await this.sandboxes.resolveWorkloadId(
				sandboxId,
				authContext.organizationId
			),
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
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.EXPOSURE,
		targetIdFromRequest: exposureIdFromRequest,
		requestMetadata: exposedSandbox,
		resultMetadata: exposedPort,
	})
	async update(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string,
		@Body({ schema: updateExposureSchema }) input: UpdateExposureDto
	): Promise<ExposureDto> {
		return this.exposureService.update(
			authContext.organizationId,
			await this.sandboxes.resolveWorkloadId(
				sandboxId,
				authContext.organizationId
			),
			exposureId,
			input
		);
	}

	@Delete(':exposureId')
	@RequiredOrganizationPermissions({ sandboxes: ['delete'] })
	@ApiOperation({
		summary: 'Request deletion of a canonical sandbox exposure',
		operationId: 'deleteSandboxExposure',
	})
	@ApiEmptyResponse({ status: HttpStatus.ACCEPTED })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.EXPOSURE,
		targetIdFromRequest: exposureIdFromRequest,
		requestMetadata: exposedSandbox,
	})
	async remove(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string
	): Promise<void> {
		return this.exposureService.remove(
			authContext.organizationId,
			await this.sandboxes.resolveWorkloadId(
				sandboxId,
				authContext.organizationId
			),
			exposureId
		);
	}
}
