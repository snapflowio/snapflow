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
	Patch,
	Post,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Response } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type AdminCreateRegistryDto,
	type AdminUpdateRegistryDto,
	adminCreateRegistrySchema,
	adminUpdateRegistrySchema,
} from '../dto/admin-registry.dto';
import {
	type ContainerRegistryDto,
	containerRegistrySchema,
	toContainerRegistryDto,
} from '../dto/registry.dto';
import { RegistryService } from '../services/registry.service';

const registryAuditBody = (
	request: TypedRequest<Partial<AdminCreateRegistryDto>>
) => ({
	registryName: request.body?.registryName,
	registryUrl: request.body?.registryUrl,
});

@Controller('admin/registries')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminRegistryController {
	constructor(
		private readonly registries: RegistryService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List the registries the platform owns',
		operationId: 'adminListPlatformRegistries',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: containerRegistrySchema,
		isArray: true,
	})
	async list(): Promise<ContainerRegistryDto[]> {
		return (await this.registries.findPlatformRegistries()).map(
			toContainerRegistryDto
		);
	}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Create a platform registry that machines pull images with',
		operationId: 'adminCreatePlatformRegistry',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: containerRegistrySchema,
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.REGISTRY,
		targetIdFromResult: (result: ContainerRegistryDto) => result?.id,
		requestMetadata: { body: registryAuditBody },
	})
	async create(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: adminCreateRegistrySchema })
		input: AdminCreateRegistryDto,
		@Res({ passthrough: true }) response: Response
	): Promise<ContainerRegistryDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: context.organizationId,
				principal: context.principal,
				method: 'POST',
				routeTemplate: '/admin/registries',
				fingerprintInput: input,
			},
			async (manager) => {
				const registry = await this.registries.createPlatformRegistry(
					input,
					manager
				);
				return {
					body: toContainerRegistryDto(registry),
					status: HttpStatus.CREATED,
					resource: { type: AuditTarget.REGISTRY, id: registry.id },
				};
			}
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}

	@Patch(':id')
	@ApiOperation({
		summary: 'Update a platform registry',
		operationId: 'adminUpdatePlatformRegistry',
	})
	@ApiParam({ name: 'id', description: 'ID of the registry' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: containerRegistrySchema,
	})
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.REGISTRY,
		targetIdFromRequest: (request) => request.params.id,
		requestMetadata: { body: registryAuditBody },
	})
	async update(
		@Param('id') registryId: string,
		@Body({ schema: adminUpdateRegistrySchema })
		input: AdminUpdateRegistryDto
	): Promise<ContainerRegistryDto> {
		await this.registries.assertPlatformRegistry(registryId);
		return toContainerRegistryDto(
			await this.registries.update(registryId, input)
		);
	}

	@Delete(':id')
	@ApiOperation({
		summary: 'Delete a platform registry',
		operationId: 'adminDeletePlatformRegistry',
	})
	@ApiParam({ name: 'id', description: 'ID of the registry' })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.REGISTRY,
		targetIdFromRequest: (request) => request.params.id,
	})
	async delete(@Param('id') registryId: string): Promise<void> {
		await this.registries.assertPlatformRegistry(registryId);
		await this.registries.remove(registryId);
	}
}
