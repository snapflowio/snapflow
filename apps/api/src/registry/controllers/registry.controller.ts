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
	UseGuards,
} from '@nestjs/common';
import {
	ApiHeader,
	ApiOperation,
	ApiParam,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Response } from 'express';
import {
	Audit,
	MASKED_AUDIT_VALUE,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type ContainerRegistryDto,
	type CreateRegistryDto,
	containerRegistrySchema,
	createRegistrySchema,
	type TestRegistryDto,
	testRegistrySchema,
	toContainerRegistryDto,
	type UpdateRegistryDto,
	updateRegistrySchema,
} from '../dto/registry.dto';
import { RegistryAccessGuard } from '../guards/registry-access.guard';
import { RegistryService } from '../services/registry.service';

const REGISTRY_ID_PARAM = 'id';
const REGISTRIES_ROUTE = '/registries';
const registryIdParam = {
	name: REGISTRY_ID_PARAM,
	description: 'ID of the registry',
	type: 'string',
} as const;

function registryAuditBody(request: TypedRequest<Partial<CreateRegistryDto>>) {
	return {
		registryName: request.body?.registryName,
		registryUrl: request.body?.registryUrl,
		username: request.body?.username,
		password: request.body?.password ? MASKED_AUDIT_VALUE : undefined,
		imagePrefix: request.body?.imagePrefix,
	};
}

@Controller('registries')
@ApiTags(OpenApiTag.REGISTRIES)
export class RegistryController {
	constructor(
		private readonly registries: RegistryService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Create a registry after logging in to it',
		operationId: 'createRegistry',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: containerRegistrySchema,
	})
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description: 'The registry rejected the login',
	})
	@RequiredOrganizationPermissions({ registries: ['write'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.REGISTRY,
		targetIdFromResult: (result: ContainerRegistryDto) => result?.id,
		requestMetadata: { body: registryAuditBody },
	})
	async create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createRegistrySchema }) input: CreateRegistryDto,
		@Res({ passthrough: true }) response: Response
	): Promise<ContainerRegistryDto> {
		const verified = await this.registries.verified(
			input,
			authContext.organizationId
		);
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: REGISTRIES_ROUTE,
				fingerprintInput: input,
			},
			async (manager) => {
				const registry = await this.registries.create(
					verified,
					authContext.organizationId,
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

	@Get()
	@ApiOperation({
		summary: 'List the registries of the organization',
		operationId: 'listRegistries',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: containerRegistrySchema,
		isArray: true,
	})
	@RequiredAnyOrganizationPermissions({
		registries: ['read', 'write', 'delete'],
	})
	async list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<ContainerRegistryDto[]> {
		const registries = await this.registries.list(authContext.organizationId);
		return registries.map(toContainerRegistryDto);
	}

	@Post('test')
	@ApiOperation({
		summary: 'Log in to a registry with the given credentials',
		operationId: 'testRegistry',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description: 'The registry rejected the login',
	})
	@RequiredAnyOrganizationPermissions({
		registries: ['read', 'write', 'delete'],
	})
	test(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: testRegistrySchema }) input: TestRegistryDto
	): Promise<void> {
		return this.registries.test(input, authContext.organizationId);
	}

	@Get(`:${REGISTRY_ID_PARAM}`)
	@ApiOperation({ summary: 'Get registry', operationId: 'getRegistry' })
	@ApiParam(registryIdParam)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: containerRegistrySchema,
	})
	@UseGuards(RegistryAccessGuard)
	@RequiredAnyOrganizationPermissions({
		registries: ['read', 'write', 'delete'],
	})
	async findOne(
		@Param(REGISTRY_ID_PARAM) registryId: string
	): Promise<ContainerRegistryDto> {
		return toContainerRegistryDto(
			await this.registries.findOneOrFail(registryId)
		);
	}

	@Post(`:${REGISTRY_ID_PARAM}/test`)
	@ApiOperation({
		summary: 'Log in to a registry with its stored credentials',
		operationId: 'testStoredRegistry',
	})
	@ApiParam(registryIdParam)
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description: 'The registry rejected the login',
	})
	@UseGuards(RegistryAccessGuard)
	@RequiredAnyOrganizationPermissions({
		registries: ['read', 'write', 'delete'],
	})
	testStored(@Param(REGISTRY_ID_PARAM) registryId: string): Promise<void> {
		return this.registries.testStored(registryId);
	}

	@Patch(`:${REGISTRY_ID_PARAM}`)
	@ApiOperation({
		summary: 'Update a registry after logging in to it',
		operationId: 'updateRegistry',
	})
	@ApiParam(registryIdParam)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: containerRegistrySchema,
	})
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description:
			'The registry rejected the login, or its URL moved to another origin without the password',
	})
	@UseGuards(RegistryAccessGuard)
	@RequiredOrganizationPermissions({ registries: ['write'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.REGISTRY,
		targetIdFromRequest: (request) => request.params[REGISTRY_ID_PARAM],
		requestMetadata: { body: registryAuditBody },
	})
	async update(
		@Param(REGISTRY_ID_PARAM) registryId: string,
		@Body({ schema: updateRegistrySchema }) input: UpdateRegistryDto
	): Promise<ContainerRegistryDto> {
		return toContainerRegistryDto(
			await this.registries.update(registryId, input)
		);
	}

	@Delete(`:${REGISTRY_ID_PARAM}`)
	@ApiOperation({ summary: 'Delete registry', operationId: 'deleteRegistry' })
	@ApiParam(registryIdParam)
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@UseGuards(RegistryAccessGuard)
	@RequiredOrganizationPermissions({ registries: ['delete'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.REGISTRY,
		targetIdFromRequest: (request) => request.params[REGISTRY_ID_PARAM],
	})
	remove(@Param(REGISTRY_ID_PARAM) registryId: string): Promise<void> {
		return this.registries.remove(registryId);
	}
}
