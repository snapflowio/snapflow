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
	ParseUUIDPipe,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type DeploymentDto,
	deploymentSchema,
	toDeploymentDto,
} from '../../deployment/dto/deployment.dto';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ServiceAccessGuard } from '../../service/guards/service-access.guard';
import {
	type CreateDatabaseImportDto,
	createDatabaseImportSchema,
	type DatabaseImportDto,
	databaseImportSchema,
	type RestoreDatabaseDto,
	restoreDatabaseSchema,
	type StartDatabaseImportDto,
	startDatabaseImportSchema,
} from '../dto/database-restore.dto';
import { DatabaseImportService } from '../services/database-import.service';
import { DatabaseRestoreService } from '../services/database-restore.service';

@Controller('services/:serviceId')
@ApiTags(OpenApiTag.BACKUPS)
@ApiErrorResponse()
@UseGuards(ServiceAccessGuard)
export class DatabaseRestoreController {
	constructor(
		private readonly restores: DatabaseRestoreService,
		private readonly imports: DatabaseImportService
	) {}

	@Post('restore-database')
	@ApiOperation({
		summary: 'Restore a database from a destination',
		description:
			'Loads a dump of the same engine from a destination into a database or into a database of a Compose project, also after the service that made it was deleted. Databases refuse a dump of a newer server version.',
		operationId: 'restoreDatabase',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: deploymentSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@RequiredOrganizationPermissions({
		backups: ['restore'],
		destinations: ['read'],
	})
	@Audit({
		action: AuditAction.RESTORE,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
		requestMetadata: {
			serviceName: (request) => request.body.serviceName,
			destinationId: (request) => request.body.destinationId,
			file: (request) => request.body.file,
		},
	})
	async restoreDatabase(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: restoreDatabaseSchema }) input: RestoreDatabaseDto
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.restores.restore(authContext, serviceId, input)
		);
	}

	@Post('database-imports')
	@ApiOperation({
		summary: 'Prepare a database dump upload',
		description:
			'Returns a link that accepts one dump file of the given size. Start the import after the upload.',
		operationId: 'createDatabaseImport',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: databaseImportSchema,
	})
	@ThrottlerScope(RateLimitThrottler.OBJECT_STORAGE_UPLOADS)
	@RequiredOrganizationPermissions({ backups: ['restore'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
		requestMetadata: {
			serviceName: (request) => request.body.serviceName,
			importSizeBytes: (request) => request.body.sizeBytes,
		},
	})
	createDatabaseImport(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createDatabaseImportSchema })
		input: CreateDatabaseImportDto
	): Promise<DatabaseImportDto> {
		return this.imports.create(authContext.organizationId, serviceId, input);
	}

	@Post('database-imports/:importId/start')
	@ApiOperation({
		summary: 'Import an uploaded database dump',
		description:
			'Checks the format of the uploaded file and loads it into the running database. The file is deleted afterwards.',
		operationId: 'startDatabaseImport',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: deploymentSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@RequiredOrganizationPermissions({ backups: ['restore'] })
	@Audit({
		action: AuditAction.IMPORT,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
		requestMetadata: {
			serviceName: (request) => request.body.serviceName,
			databaseName: (request) => request.body.databaseName,
			replaceExisting: (request) => request.body.replaceExisting,
		},
	})
	async startDatabaseImport(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Param('importId', ParseUUIDPipe) importId: string,
		@Body({ schema: startDatabaseImportSchema }) input: StartDatabaseImportDto
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.imports.start(
				authContext.organizationId,
				serviceId,
				importId,
				input
			)
		);
	}
}
