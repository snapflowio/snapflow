/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	Delete,
	Get,
	HttpStatus,
	Param,
	ParseUUIDPipe,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type SshKnownHostDto,
	sshKnownHostSchema,
	toSshKnownHostDto,
} from '../dto/ssh-known-host.dto';
import { SshKnownHostService } from '../services/ssh-known-host.service';

@Controller('ssh-known-hosts')
@ApiTags(OpenApiTag.SSH_KEYS)
@ApiErrorResponse()
export class SshKnownHostController {
	constructor(private readonly knownHosts: SshKnownHostService) {}

	@Get()
	@ApiOperation({
		summary: 'List known SSH hosts',
		description:
			'Lists the git servers whose host key was saved on the first connection. GitHub, GitLab.com and Bitbucket are checked against their published keys and are not listed.',
		operationId: 'listSshKnownHosts',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sshKnownHostSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ ssh_keys: ['read'] })
	async listSshKnownHosts(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<SshKnownHostDto[]> {
		const knownHosts = await this.knownHosts.list(authContext.organizationId);
		return knownHosts.map(toSshKnownHostDto);
	}

	@Delete(':knownHostId')
	@ApiOperation({
		summary: 'Forget a known SSH host',
		description:
			'Deletes the saved host key; the next connection saves the key the server presents then. Use it only after your server got a new host key.',
		operationId: 'deleteSshKnownHost',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Known host deleted',
	})
	@RequiredOrganizationPermissions({ ssh_keys: ['delete'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.SSH_KNOWN_HOST,
		targetIdFromRequest: (request) => request.params.knownHostId,
	})
	deleteSshKnownHost(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('knownHostId', ParseUUIDPipe) knownHostId: string
	): Promise<void> {
		return this.knownHosts.remove(authContext.organizationId, knownHostId);
	}
}
