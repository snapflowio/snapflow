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
	type CreateVolumeArchiveDto,
	createVolumeArchiveSchema,
	type RestoreVolumeArchiveDto,
	restoreVolumeArchiveSchema,
	toVolumeArchiveDto,
	toVolumeArchiveListItemDto,
	type UpdateVolumeArchiveDto,
	updateVolumeArchiveSchema,
	type VolumeArchiveDto,
	type VolumeArchivePageDto,
	volumeArchivePageSchema,
	volumeArchiveSchema,
} from '../dto/volume-archive.dto';
import { VolumeArchiveAccessGuard } from '../guards/volume-archive-access.guard';
import { VolumeArchiveService } from '../services/volume-archive.service';
import { VolumeRestoreService } from '../services/volume-restore.service';

const auditVolumeArchive = (action: AuditAction) =>
	Audit({
		action,
		targetType: AuditTarget.VOLUME_ARCHIVE,
		targetIdFromRequest: (request) => request.params.volumeArchiveId,
	});

const auditFile = (action: AuditAction, source: 'query' | 'body') =>
	Audit({
		action,
		targetType: AuditTarget.VOLUME_ARCHIVE,
		targetIdFromRequest: (request) => request.params.volumeArchiveId,
		requestMetadata: { file: (request) => request[source].file },
	});

@Controller()
@ApiTags(OpenApiTag.BACKUPS)
@ApiErrorResponse()
export class VolumeArchiveController {
	constructor(
		private readonly backups: VolumeArchiveService,
		private readonly files: BackupFileService,
		private readonly restores: VolumeRestoreService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Get('volume-archives')
	@ApiOperation({
		summary: 'List volume backups',
		description:
			'Lists the volume backups of every service in the organization with their latest run, newest first.',
		operationId: 'listOrganizationVolumeArchives',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: volumeArchivePageSchema,
	})
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async listOrganizationVolumeArchives(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<VolumeArchivePageDto> {
		const page = await this.backups.listAll(
			authContext.organizationId,
			query,
			await this.memberAccess.scopedServiceIds(authContext)
		);
		return { ...page, items: page.items.map(toVolumeArchiveListItemDto) };
	}

	@Get('services/:serviceId/volume-archives')
	@ApiOperation({
		summary: 'List the volume backups of a service',
		operationId: 'listVolumeArchives',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: volumeArchiveSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async listVolumeArchives(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<VolumeArchiveDto[]> {
		const backups = await this.backups.list(
			authContext.organizationId,
			serviceId
		);
		return backups.map(toVolumeArchiveDto);
	}

	@Post('services/:serviceId/volume-archives')
	@ApiOperation({
		summary: 'Create a volume backup',
		description:
			'Archives a volume of the service into a destination whenever the cron expression is due in its time zone. With turnOff the containers stop while the files are copied.',
		operationId: 'createVolumeArchive',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: volumeArchiveSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.VOLUME_ARCHIVE,
		targetIdFromResult: (result: VolumeArchiveDto) => result?.id,
	})
	async createVolumeArchive(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createVolumeArchiveSchema }) input: CreateVolumeArchiveDto
	): Promise<VolumeArchiveDto> {
		return toVolumeArchiveDto(
			await this.backups.create(authContext.organizationId, serviceId, input)
		);
	}

	@Get('volume-archives/:volumeArchiveId')
	@ApiOperation({
		summary: 'Get a volume backup',
		operationId: 'getVolumeArchive',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: volumeArchiveSchema })
	@UseGuards(VolumeArchiveAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async getVolumeArchive(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeArchiveId') backupId: string
	): Promise<VolumeArchiveDto> {
		return toVolumeArchiveDto(
			await this.backups.findOne(authContext.organizationId, backupId)
		);
	}

	@Patch('volume-archives/:volumeArchiveId')
	@ApiOperation({
		summary: 'Update a volume backup',
		description:
			'Changes the backup or turns it on or off. Files written to another destination or prefix before stay there and no longer count for the retention.',
		operationId: 'updateVolumeArchive',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: volumeArchiveSchema })
	@UseGuards(VolumeArchiveAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['write'] })
	@auditVolumeArchive(AuditAction.UPDATE)
	async updateVolumeArchive(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeArchiveId') backupId: string,
		@Body({ schema: updateVolumeArchiveSchema }) input: UpdateVolumeArchiveDto
	): Promise<VolumeArchiveDto> {
		return toVolumeArchiveDto(
			await this.backups.update(authContext.organizationId, backupId, input)
		);
	}

	@Delete('volume-archives/:volumeArchiveId')
	@ApiOperation({
		summary: 'Delete a volume backup',
		description:
			'Stops a run in progress and deletes the runs and their logs. The files stay in the destination unless deleteFiles is set.',
		operationId: 'deleteVolumeArchive',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Backup deleted',
	})
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(VolumeArchiveAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['delete'] })
	@auditVolumeArchive(AuditAction.DELETE)
	deleteVolumeArchive(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeArchiveId') backupId: string,
		@Query({ schema: deleteBackupQuerySchema }) query: DeleteBackupQueryDto
	): Promise<void> {
		return this.backups.remove(
			authContext.organizationId,
			backupId,
			query.deleteFiles
		);
	}

	@Post('volume-archives/:volumeArchiveId/run')
	@ApiOperation({
		summary: 'Run a volume backup now',
		description:
			'Starts the backup once without changing the next scheduled time. Works while the backup is turned off.',
		operationId: 'runVolumeArchive',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: deploymentSchema })
	@UseGuards(VolumeArchiveAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['write'] })
	@auditVolumeArchive(AuditAction.RUN)
	async runVolumeArchive(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeArchiveId') backupId: string
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.backups.run(authContext.organizationId, backupId)
		);
	}

	@Get('volume-archives/:volumeArchiveId/runs')
	@ApiOperation({
		summary: 'List the runs of a volume backup',
		description:
			'Lists the latest runs, newest first. The description of a run is the key of the file it wrote.',
		operationId: 'listVolumeArchiveRuns',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: deploymentSchema,
		isArray: true,
	})
	@UseGuards(VolumeArchiveAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async listVolumeArchiveRuns(
		@Param('volumeArchiveId') backupId: string
	): Promise<DeploymentDto[]> {
		const runs = await this.backups.listRuns(backupId);
		return runs.map(toDeploymentDto);
	}

	@Get('volume-archives/:volumeArchiveId/files')
	@ApiOperation({
		summary: 'List the files of a volume backup',
		description: 'Lists the newest files this backup wrote to its destination.',
		operationId: 'listVolumeArchiveFiles',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: backupFileListSchema })
	@UseGuards(VolumeArchiveAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['read'] })
	@ContractEndedAccess()
	async listVolumeArchiveFiles(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeArchiveId') backupId: string,
		@Query({ schema: backupFilesQuerySchema }) query: BackupFilesQueryDto
	): Promise<BackupFileListDto> {
		return toBackupFileListDto(
			await this.files.list(
				await this.backups.findOne(authContext.organizationId, backupId),
				query.search
			)
		);
	}

	@Get('volume-archives/:volumeArchiveId/files/download-url')
	@ApiOperation({
		summary: 'Get a download link for a volume backup file',
		description:
			'Returns a short-lived link. Encrypted files need the age key of the destination. Every call is recorded in the audit log.',
		operationId: 'getVolumeArchiveDownloadUrl',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: backupDownloadSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(VolumeArchiveAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['restore'] })
	@ContractEndedAccess()
	@auditFile(AuditAction.DOWNLOAD, 'query')
	async getVolumeArchiveDownloadUrl(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeArchiveId') backupId: string,
		@Query({ schema: backupFileQuerySchema }) query: BackupFileQueryDto
	): Promise<BackupDownloadDto> {
		const backup = await this.backups.findOne(
			authContext.organizationId,
			backupId
		);
		return { url: await this.files.downloadUrl(backup, query.file) };
	}

	@Post('volume-archives/:volumeArchiveId/restore')
	@ApiOperation({
		summary: 'Restore a volume backup',
		description:
			'Stops the containers, replaces the content of the volume with the file and starts them again.',
		operationId: 'restoreVolumeArchive',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: deploymentSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(VolumeArchiveAccessGuard)
	@RequiredOrganizationPermissions({ backups: ['restore'] })
	@auditFile(AuditAction.RESTORE, 'body')
	async restoreVolumeArchive(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeArchiveId') backupId: string,
		@Body({ schema: restoreVolumeArchiveSchema }) input: RestoreVolumeArchiveDto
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
