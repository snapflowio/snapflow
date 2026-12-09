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
	Patch,
	Post,
	Query,
	Res,
	UseGuards,
} from '@nestjs/common';
import {
	ApiHeader,
	ApiOperation,
	ApiParam,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import type { Response } from 'express';
import {
	Audit,
	MASKED_AUDIT_VALUE,
	TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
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
	type CreateDockerRegistryDto,
	createDockerRegistrySchema,
} from '../dto/create-docker-registry.dto';
import {
	type DockerRegistryDto,
	type DockerRegistryPageDto,
	dockerRegistryPageSchema,
	dockerRegistrySchema,
	toDockerRegistryDto,
} from '../dto/docker-registry.dto';
import {
	type UpdateDockerRegistryDto,
	updateDockerRegistrySchema,
} from '../dto/update-docker-registry.dto';
import { RegistryType } from '../enums/registry-type.enum';
import { DockerRegistryAccessGuard } from '../guards/docker-registry-access.guard';
import { DockerRegistryService } from '../services/docker-registry.service';

@Controller('docker-registry')
@ApiTags(OpenApiTag.REGISTRIES)
export class DockerRegistryController {
	constructor(
		private readonly dockerRegistryService: DockerRegistryService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Create registry',
		operationId: 'createRegistry',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		description: 'The docker registry has been successfully created.',
		schema: dockerRegistrySchema,
	})
	@RequiredOrganizationPermissions({ registries: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.DOCKER_REGISTRY,
		targetIdFromResult: (result: DockerRegistryDto) => result?.id,
		requestMetadata: {
			body: (req: TypedRequest<CreateDockerRegistryDto>) => ({
				name: req.body?.name,
				username: req.body?.username,
				password: req.body?.password ? MASKED_AUDIT_VALUE : undefined,
				url: req.body?.url,
				project: req.body?.project,
			}),
		},
	})
	async create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createDockerRegistrySchema })
		createDockerRegistryDto: CreateDockerRegistryDto,
		@Res({ passthrough: true }) response: Response
	): Promise<DockerRegistryDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/docker-registry',
				fingerprintInput: createDockerRegistryDto,
			},
			async (manager) => {
				const registry = await this.dockerRegistryService.create(
					{
						...createDockerRegistryDto,
						registryType: RegistryType.ORGANIZATION,
					},
					authContext.organizationId,
					manager
				);
				return {
					body: toDockerRegistryDto(registry),
					status: HttpStatus.CREATED,
					resource: { type: 'docker_registry', id: registry.id },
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
		summary: 'List registries',
		operationId: 'listRegistries',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'List of all docker registries',
		schema: dockerRegistryPageSchema,
	})
	@RequiredAnyOrganizationPermissions({
		registries: ['read', 'write', 'delete'],
	})
	async findAll(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<DockerRegistryPageDto> {
		const page = await this.dockerRegistryService.findPage(
			authContext.organizationId,
			RegistryType.ORGANIZATION,
			query.limit,
			query.cursor
		);
		return {
			...page,
			items: page.items.map(toDockerRegistryDto),
		};
	}

	@Get(':id')
	@ApiOperation({
		summary: 'Get registry',
		operationId: 'getRegistry',
	})
	@ApiParam({
		name: 'id',
		description: 'ID of the docker registry',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'The docker registry',
		schema: dockerRegistrySchema,
	})
	@UseGuards(DockerRegistryAccessGuard)
	@RequiredAnyOrganizationPermissions({
		registries: ['read', 'write', 'delete'],
	})
	async findOne(@Param('id') registryId: string): Promise<DockerRegistryDto> {
		return toDockerRegistryDto(
			await this.dockerRegistryService.findOneOrFail(registryId)
		);
	}

	@Patch(':id')
	@ApiOperation({
		summary: 'Update registry',
		operationId: 'updateRegistry',
	})
	@ApiParam({
		name: 'id',
		description: 'ID of the docker registry',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'The docker registry has been successfully updated.',
		schema: dockerRegistrySchema,
	})
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description:
			'The registry URL changed to another origin without the password',
	})
	@UseGuards(DockerRegistryAccessGuard)
	@RequiredOrganizationPermissions({ registries: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.DOCKER_REGISTRY,
		targetIdFromRequest: (req) => req.params.id,
		requestMetadata: {
			body: (req: TypedRequest<UpdateDockerRegistryDto>) => ({
				name: req.body?.name,
				url: req.body?.url,
				username: req.body?.username,
				password: req.body?.password ? MASKED_AUDIT_VALUE : undefined,
				project: req.body?.project,
			}),
		},
	})
	async update(
		@Param('id') registryId: string,
		@Body({ schema: updateDockerRegistrySchema })
		updateDockerRegistryDto: UpdateDockerRegistryDto
	): Promise<DockerRegistryDto> {
		const dockerRegistry = await this.dockerRegistryService.update(
			registryId,
			updateDockerRegistryDto
		);
		return toDockerRegistryDto(dockerRegistry);
	}

	@Delete(':id')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Delete registry',
		operationId: 'deleteRegistry',
	})
	@ApiParam({
		name: 'id',
		description: 'ID of the docker registry',
		type: 'string',
	})
	@ApiResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'The docker registry has been successfully deleted.',
	})
	@UseGuards(DockerRegistryAccessGuard)
	@RequiredOrganizationPermissions({ registries: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.DOCKER_REGISTRY,
		targetIdFromRequest: (req) => req.params.id,
	})
	async remove(@Param('id') registryId: string): Promise<void> {
		return this.dockerRegistryService.remove(registryId);
	}
}
