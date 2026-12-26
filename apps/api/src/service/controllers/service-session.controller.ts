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
import { ForbidImpersonation } from '../../auth/decorators/forbid-impersonation.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type ProtectedAccessGrantDto,
	protectedAccessGrantSchema,
} from '../../networking/dto/protected-access.dto';
import { SYSTEM_EXPOSURE_SERVICE } from '../../networking/enums/system-exposure-service.enum';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type OpenServiceSessionDto,
	openServiceSessionSchema,
} from '../dto/service-action.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceSessionService } from '../services/runtime/service-session.service';

@Controller('services')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceSessionController {
	constructor(private readonly sessions: ServiceSessionService) {}

	@Post(':serviceId/logs/live')
	@ForbidImpersonation()
	@ApiOperation({
		summary: 'Open a live tail of the service logs',
		description:
			'Issues a single-use access link to a newline-delimited JSON stream of new log records of one running replica.',
		operationId: 'openServiceLiveLogs',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: protectedAccessGrantSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	openServiceLiveLogs(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: openServiceSessionSchema })
		{ workloadId }: OpenServiceSessionDto
	): Promise<ProtectedAccessGrantDto> {
		return this.sessions.open(
			authContext,
			serviceId,
			SYSTEM_EXPOSURE_SERVICE.LOGS,
			workloadId
		);
	}

	@Post(':serviceId/terminal')
	@ForbidImpersonation()
	@ApiOperation({
		summary: 'Open a terminal in a service container',
		description:
			'Issues a single-use access link to a shell in the container of one running replica. When the service runs several containers, add a container query parameter to the opened link.',
		operationId: 'openServiceTerminal',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: protectedAccessGrantSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ terminal: ['use'] })
	@Audit({
		action: AuditAction.OPEN_TERMINAL,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	openServiceTerminal(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: openServiceSessionSchema })
		{ workloadId }: OpenServiceSessionDto
	): Promise<ProtectedAccessGrantDto> {
		return this.sessions.open(
			authContext,
			serviceId,
			SYSTEM_EXPOSURE_SERVICE.TERMINAL,
			workloadId
		);
	}

	@Post(':serviceId/files')
	@ForbidImpersonation()
	@ApiOperation({
		summary: 'Open the files of a service container',
		description:
			'Issues a single-use access link to the filesystem of the container of one running replica. The link reaches file operations only. When the service runs several containers, add a container query parameter to every file request.',
		operationId: 'openServiceFiles',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: protectedAccessGrantSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ terminal: ['use'] })
	@Audit({
		action: AuditAction.OPEN_FILES,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	openServiceFiles(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: openServiceSessionSchema })
		{ workloadId }: OpenServiceSessionDto
	): Promise<ProtectedAccessGrantDto> {
		return this.sessions.open(
			authContext,
			serviceId,
			SYSTEM_EXPOSURE_SERVICE.TOOLBOX,
			workloadId
		);
	}
}
