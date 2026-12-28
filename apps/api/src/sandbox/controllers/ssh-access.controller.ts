/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	Controller,
	DefaultValuePipe,
	Delete,
	Get,
	Headers,
	HttpStatus,
	Param,
	ParseIntPipe,
	ParseUUIDPipe,
	Post,
	Query,
	Res,
	UseGuards,
} from '@nestjs/common';
import {
	ApiHeader,
	ApiOperation,
	ApiParam,
	ApiQuery,
	ApiTags,
} from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Response } from 'express';
import { Audit } from '../../audit/decorators/audit.decorator';
import { ForbidImpersonation } from '../../auth/decorators/forbid-impersonation.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import { NetworkingErrorCode } from '../../networking/enums/networking-error-code.enum';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { SSH_ACCESS } from '../constants/ssh-access.constants';
import {
	type SshAccessDto,
	type SshAccessGrantDto,
	sshAccessGrantSchema,
	sshAccessSchema,
	toIssuedSshAccessDto,
	toSshAccessDto,
	toSshAccessGrantDto,
} from '../dto/ssh-access.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SshAccessService } from '../services/ssh/ssh-access.service';
import { SshRelayService } from '../services/ssh/ssh-relay.service';

function lifetimeInvalid(): BadRequestException {
	return new BadRequestException(
		apiError(
			NetworkingErrorCode.ACCESS_LIFETIME_INVALID,
			`SSH access lasts a whole number of minutes from ${SSH_ACCESS.minimumLifetimeMinutes} to ${SSH_ACCESS.maximumLifetimeMinutes}.`
		)
	);
}

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
export class SshAccessController {
	constructor(
		private readonly accesses: SshAccessService,
		private readonly relays: SshRelayService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Post(':sandboxIdOrName/ssh-access')
	@ForbidImpersonation()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Create SSH access through the canonical Edge relay',
		operationId: 'createSshAccess',
	})
	@ApiParam({ name: 'sandboxIdOrName', type: 'string' })
	@ApiQuery({
		name: 'expiresInMinutes',
		required: false,
		schema: {
			type: 'integer',
			minimum: SSH_ACCESS.minimumLifetimeMinutes,
			maximum: SSH_ACCESS.maximumLifetimeMinutes,
			default: SSH_ACCESS.defaultLifetimeMinutes,
		},
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: sshAccessSchema })
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.CREATE_SSH_ACCESS,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (request) => request.params.sandboxIdOrName,
		targetIdFromResult: (result: SshAccessDto) => result?.sandboxId,
		requestMetadata: {
			query: (request) => ({
				expiresInMinutes: request.query.expiresInMinutes,
			}),
		},
	})
	async create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Query(
			'expiresInMinutes',
			new DefaultValuePipe(SSH_ACCESS.defaultLifetimeMinutes),
			new ParseIntPipe({ exceptionFactory: lifetimeInvalid })
		)
		expiresInMinutes: number,
		@Res({ passthrough: true }) response: Response
	): Promise<SshAccessDto> {
		if (
			expiresInMinutes < SSH_ACCESS.minimumLifetimeMinutes ||
			expiresInMinutes > SSH_ACCESS.maximumLifetimeMinutes
		) {
			throw lifetimeInvalid();
		}
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/sandbox/:sandboxIdOrName/ssh-access',
				fingerprintInput: { sandboxIdOrName, expiresInMinutes },
			},
			async (manager) => {
				const access = await this.accesses.create(
					sandboxIdOrName,
					expiresInMinutes,
					{
						userId: authContext.userId,
						organizationId: authContext.organizationId,
						credential: {
							type: authContext.credential.type,
							id: authContext.credential.id,
						},
					},
					manager
				);
				return {
					body: toIssuedSshAccessDto(access),
					status: HttpStatus.OK,
					sensitive: true,
					resource: { type: AuditTarget.SANDBOX, id: access.sandboxId },
				};
			}
		);
		markIdempotentReplay(response, result.replayed);
		const relay = await this.relays.waitForActive(result.body.token);
		return toSshAccessDto(
			result.body,
			relay.host,
			relay.port,
			relay.machineHostPublicKey
		);
	}

	@Get(':sandboxIdOrName/ssh-access')
	@ApiOperation({
		summary: 'List active SSH access grants for a sandbox',
		operationId: 'listSshAccess',
	})
	@ApiParam({ name: 'sandboxIdOrName', type: 'string' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sshAccessGrantSchema,
		isArray: true,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string
	): Promise<SshAccessGrantDto[]> {
		const grants = await this.accesses.listActive(
			sandboxIdOrName,
			authContext.organizationId
		);
		return grants.map(toSshAccessGrantDto);
	}

	@Delete(':sandboxIdOrName/ssh-access/:accessId')
	@ApiOperation({
		summary: 'Revoke one SSH access grant',
		operationId: 'revokeSshAccessGrant',
	})
	@ApiParam({ name: 'sandboxIdOrName', type: 'string' })
	@ApiParam({ name: 'accessId', type: 'string', format: 'uuid' })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.REVOKE_SSH_ACCESS,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (request) => request.params.sandboxIdOrName,
		requestMetadata: {
			params: (request) => ({ accessId: request.params.accessId }),
		},
	})
	async revokeGrant(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Param('accessId', ParseUUIDPipe) accessId: string
	): Promise<void> {
		await this.accesses.revokeGrant(
			sandboxIdOrName,
			accessId,
			authContext.organizationId
		);
	}
}
