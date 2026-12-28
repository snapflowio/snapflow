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
	Patch,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateSshKeyDto,
	createSshKeySchema,
	type SshKeyDto,
	sshKeySchema,
	toSshKeyDto,
	type UpdateSshKeyDto,
	updateSshKeySchema,
} from '../dto/ssh-key.dto';
import { SshKeyAccessGuard } from '../guards/ssh-key-access.guard';
import { SshKeyService } from '../services/ssh-key.service';

function createAuditBody({ body }: TypedRequest<Partial<CreateSshKeyDto>>) {
	return {
		name: body?.name,
		type: body?.type,
		imported: body?.privateKey !== undefined,
	};
}

@Controller('ssh-keys')
@ApiTags(OpenApiTag.SSH_KEYS)
@ApiErrorResponse()
export class SshKeyController {
	constructor(private readonly sshKeys: SshKeyService) {}

	@Get()
	@ApiOperation({
		summary: 'List SSH keys',
		description:
			'Lists the SSH keys services clone private repositories with, newest first. Private keys are never returned.',
		operationId: 'listSshKeys',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sshKeySchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ ssh_keys: ['read'] })
	async listSshKeys(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<SshKeyDto[]> {
		const keys = await this.sshKeys.list(authContext.organizationId);
		return keys.map(toSshKeyDto);
	}

	@Post()
	@ApiOperation({
		summary: 'Generate or import an SSH key',
		description:
			'Generates a key, or imports the given private key. Add the returned public key to the git server.',
		operationId: 'createSshKey',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: sshKeySchema })
	@RequiredOrganizationPermissions({ ssh_keys: ['write'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.SSH_KEY,
		targetIdFromResult: (result: SshKeyDto) => result?.id,
		requestMetadata: { body: createAuditBody },
	})
	async createSshKey(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createSshKeySchema }) input: CreateSshKeyDto
	): Promise<SshKeyDto> {
		return toSshKeyDto(
			await this.sshKeys.create(authContext.organizationId, input)
		);
	}

	@Get(':sshKeyId')
	@ApiOperation({ summary: 'Get an SSH key', operationId: 'getSshKey' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: sshKeySchema })
	@UseGuards(SshKeyAccessGuard)
	@RequiredOrganizationPermissions({ ssh_keys: ['read'] })
	async getSshKey(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sshKeyId') sshKeyId: string
	): Promise<SshKeyDto> {
		return toSshKeyDto(
			await this.sshKeys.findOne(authContext.organizationId, sshKeyId)
		);
	}

	@Patch(':sshKeyId')
	@ApiOperation({
		summary: 'Update an SSH key',
		description:
			'Changes the name or description. The key itself cannot be replaced.',
		operationId: 'updateSshKey',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: sshKeySchema })
	@UseGuards(SshKeyAccessGuard)
	@RequiredOrganizationPermissions({ ssh_keys: ['write'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.SSH_KEY,
		targetIdFromRequest: (request) => request.params.sshKeyId,
		requestMetadata: {
			body: ({ body }: TypedRequest<UpdateSshKeyDto>) => ({
				name: body?.name,
			}),
		},
	})
	async updateSshKey(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sshKeyId') sshKeyId: string,
		@Body({ schema: updateSshKeySchema }) input: UpdateSshKeyDto
	): Promise<SshKeyDto> {
		return toSshKeyDto(
			await this.sshKeys.update(authContext.organizationId, sshKeyId, input)
		);
	}

	@Delete(':sshKeyId')
	@ApiOperation({
		summary: 'Delete an SSH key',
		description: 'Fails while services use the key.',
		operationId: 'deleteSshKey',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'SSH key deleted',
	})
	@UseGuards(SshKeyAccessGuard)
	@RequiredOrganizationPermissions({ ssh_keys: ['delete'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.SSH_KEY,
		targetIdFromRequest: (request) => request.params.sshKeyId,
	})
	deleteSshKey(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sshKeyId') sshKeyId: string
	): Promise<void> {
		return this.sshKeys.remove(authContext.organizationId, sshKeyId);
	}
}
