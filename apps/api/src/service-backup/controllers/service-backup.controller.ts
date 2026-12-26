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
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { Audit } from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import {
	type BackupDownloadDto,
	type BackupFileListDto,
	type BackupFileQueryDto,
	type BackupFilesQueryDto,
	backupDownloadSchema,
	backupFileListSchema,
	backupFileQuerySchema,
	backupFilesQuerySchema,
	type DeleteBackupQueryDto,
	deleteBackupQuerySchema,
	toBackupFileListDto,
} from '../../backup/dto/backup.dto';
import { BackupFileService } from '../../backup/services/backup-file.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type DeploymentDto,
	deploymentSchema,
	toDeploymentDto,
} from '../../deployment/dto/deployment.dto';
import { ContractEndedAccess } from '../../organization/decorators/contract-ended-access.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { ServiceAccessGuard } from '../../service/guards/service-access.guard';
import {
	type CreateServiceBackupDto,
	createServiceBackupSchema,
	type RestoreServiceBackupDto,
	restoreServiceBackupSchema,
	type ServiceBackupDto,
	type ServiceBackupPageDto,
	serviceBackupPageSchema,
	serviceBackupSchema,
	toServiceBackupDto,
	toServiceBackupListItemDto,
	type UpdateServiceBackupDto,
	updateServiceBackupSchema,
} from '../dto/service-backup.dto';
import { ServiceBackupAccessGuard } from '../guards/service-backup-access.guard';
import { DatabaseRestoreService } from '../services/database-restore.service';
import { ServiceBackupService } from '../services/service-backup.service';

const auditServiceBackup = (action: AuditAction) =>
	Audit({
		action,
		targetType: AuditTarget.SERVICE_BACKUP,
		targetIdFromRequest: (request) => request.params.backupId,
	});

const auditFile = (action: AuditAction, source: 'query' | 'body') =>
	Audit({
		action,
		targetType: AuditTarget.SERVICE_BACKUP,
		targetIdFromRequest: (request) => request.params.backupId,
		requestMetadata: { file: (request) => request[source].file },
	});

@Controller()
@ApiTags(OpenApiTag.BACKUPS)
@ApiErrorResponse()
export class ServiceBackupController {
	constructor(
		private readonly backups: ServiceBackupService,
		private readonly files: BackupFileService,
		private readonly restores: DatabaseRestoreService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Get('backups')
	@ApiOperation({
		summary: 'List database backups',
		description:
			'Lists the database backups of every service in the organization with their latest run, newest first.',
		operationId: 'listOrganizationBackups',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceBackupPageSchema,
	})
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async listOrganizationBackups(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<ServiceBackupPageDto> {
		const page = await this.backups.listAll(
			authContext.organizationId,
			query,
			await this.memberAccess.scopedServiceIds(authContext)
		);
		return { ...page, items: page.items.map(toServiceBackupListItemDto) };
	}

	@Get('services/:serviceId/backups')
	@ApiOperation({
		summary: 'List the database backups of a service',
		operationId: 'listServiceBackups',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceBackupSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async listServiceBackups(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceBackupDto[]> {
		const backups = await this.backups.list(
			authContext.organizationId,
			serviceId
		);
		return backups.map(toServiceBackupDto);
	}

	@Post('services/:serviceId/backups')
	@ApiOperation({
		summary: 'Create a database backup',
		description:
			'Dumps a PostgreSQL, MySQL, MariaDB or MongoDB database into a destination whenever the cron expression is due in its time zone. A Compose project also needs the Compose service that runs the database. Redis and libSQL need a volume backup instead.',
		operationId: 'createServiceBackup',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: serviceBackupSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.SERVICE_BACKUP,
		targetIdFromResult: (result: ServiceBackupDto) => result?.id,
	})
	async createServiceBackup(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createServiceBackupSchema }) input: CreateServiceBackupDto
	): Promise<ServiceBackupDto> {
		return toServiceBackupDto(
			await this.backups.create(authContext.organizationId, serviceId, input)
		);
	}

	@Get('backups/:backupId')
	@ApiOperation({
		summary: 'Get a database backup',
		operationId: 'getServiceBackup',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceBackupSchema })
	@UseGuards(ServiceBackupAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async getServiceBackup(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('backupId') backupId: string
	): Promise<ServiceBackupDto> {
		return toServiceBackupDto(
			await this.backups.findOne(authContext.organizationId, backupId)
		);
	}

	@Patch('backups/:backupId')
	@ApiOperation({
		summary: 'Update a database backup',
		description:
			'Changes the backup or turns it on or off. Files written to another destination or prefix before stay there and no longer count for the retention.',
		operationId: 'updateServiceBackup',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceBackupSchema })
	@UseGuards(ServiceBackupAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['write'] })
	@auditServiceBackup(AuditAction.UPDATE)
	async updateServiceBackup(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('backupId') backupId: string,
		@Body({ schema: updateServiceBackupSchema }) input: UpdateServiceBackupDto
	): Promise<ServiceBackupDto> {
		return toServiceBackupDto(
			await this.backups.update(authContext.organizationId, backupId, input)
		);
	}

	@Delete('backups/:backupId')
	@ApiOperation({
		summary: 'Delete a database backup',
		description:
			'Stops a run in progress and deletes the runs and their logs. The files stay in the destination unless deleteFiles is set.',
		operationId: 'deleteServiceBackup',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Backup deleted',
	})
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(ServiceBackupAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['delete'] })
	@auditServiceBackup(AuditAction.DELETE)
	deleteServiceBackup(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('backupId') backupId: string,
		@Query({ schema: deleteBackupQuerySchema }) query: DeleteBackupQueryDto
	): Promise<void> {
		return this.backups.remove(
			authContext.organizationId,
			backupId,
			query.deleteFiles
		);
	}

	@Post('backups/:backupId/run')
	@ApiOperation({
		summary: 'Run a database backup now',
		description:
			'Starts the backup once without changing the next scheduled time. Works while the backup is turned off.',
		operationId: 'runServiceBackup',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: deploymentSchema })
	@UseGuards(ServiceBackupAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['write'] })
	@auditServiceBackup(AuditAction.RUN)
	async runServiceBackup(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('backupId') backupId: string
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.backups.run(authContext.organizationId, backupId)
		);
	}

	@Get('backups/:backupId/runs')
	@ApiOperation({
		summary: 'List the runs of a database backup',
		description:
			'Lists the latest runs, newest first. The description of a run is the key of the file it wrote.',
		operationId: 'listServiceBackupRuns',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: deploymentSchema,
		isArray: true,
	})
	@UseGuards(ServiceBackupAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async listServiceBackupRuns(
		@Param('backupId') backupId: string
	): Promise<DeploymentDto[]> {
		const runs = await this.backups.listRuns(backupId);
		return runs.map(toDeploymentDto);
	}

	@Get('backups/:backupId/files')
	@ApiOperation({
		summary: 'List the files of a database backup',
		description: 'Lists the newest files this backup wrote to its destination.',
		operationId: 'listServiceBackupFiles',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: backupFileListSchema })
	@UseGuards(ServiceBackupAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async listServiceBackupFiles(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('backupId') backupId: string,
		@Query({ schema: backupFilesQuerySchema }) query: BackupFilesQueryDto
	): Promise<BackupFileListDto> {
		return toBackupFileListDto(
			await this.files.list(
				await this.backups.findOne(authContext.organizationId, backupId),
				query.search
			)
		);
	}

	@Get('backups/:backupId/files/download-url')
	@ApiOperation({
		summary: 'Get a download link for a database backup file',
		description:
			'Returns a short-lived link. Encrypted files need the age key of the destination. Every call is recorded in the audit log.',
		operationId: 'getServiceBackupDownloadUrl',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: backupDownloadSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(ServiceBackupAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['restore'] })
	@ContractEndedAccess()
	@auditFile(AuditAction.DOWNLOAD, 'query')
	async getServiceBackupDownloadUrl(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('backupId') backupId: string,
		@Query({ schema: backupFileQuerySchema }) query: BackupFileQueryDto
	): Promise<BackupDownloadDto> {
		const backup = await this.backups.findOne(
			authContext.organizationId,
			backupId
		);
		return { url: await this.files.downloadUrl(backup, query.file) };
	}

	@Post('backups/:backupId/restore')
	@ApiOperation({
		summary: 'Restore a database backup',
		description:
			'Loads a file of this backup into its database, or into another database on the same server.',
		operationId: 'restoreServiceBackup',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: deploymentSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(ServiceBackupAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['restore'] })
	@auditFile(AuditAction.RESTORE, 'body')
	async restoreServiceBackup(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('backupId') backupId: string,
		@Body({ schema: restoreServiceBackupSchema }) input: RestoreServiceBackupDto
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.restores.restoreBackup(
				authContext,
				await this.backups.findOne(authContext.organizationId, backupId),
				input
			)
		);
	}
}
