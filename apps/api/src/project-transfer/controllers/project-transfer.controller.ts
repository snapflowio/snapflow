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
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { ProjectAccessGuard } from '../../project/guards/project-access.guard';
import { PROJECT_TRANSFER_ROUTE } from '../constants/project-transfer.constants';
import {
	type ExportProjectDto,
	exportProjectSchema,
	type ImportedProjectDto,
	type ImportProjectDto,
	importedProjectSchema,
	importProjectSchema,
	type ProjectFileDto,
	type ProjectImportPreviewDto,
	projectFileSchema,
	projectImportPreviewSchema,
	toProjectImportPreviewDto,
} from '../dto/project-transfer.dto';
import { ProjectExportService } from '../services/project-export.service';
import { ProjectImportService } from '../services/project-import.service';

@Controller()
@ApiTags(OpenApiTag.PROJECTS)
@ApiErrorResponse()
export class ProjectTransferController {
	constructor(
		private readonly exports: ProjectExportService,
		private readonly imports: ProjectImportService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Post(PROJECT_TRANSFER_ROUTE.EXPORT)
	@ApiOperation({
		summary: 'Export a project',
		description:
			'Returns the settings of the project as an encrypted file, with variables and passwords. Data in volumes and databases, backups and schedules are not included.',
		operationId: 'exportProject',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: projectFileSchema })
	@UseGuards(ProjectAccessGuard)
	@RequiredOrganizationPermissions({
		projects: ['read'],
		services: ['read'],
		env_vars: ['read'],
	})
	@Audit({
		action: AuditAction.EXPORT,
		targetType: AuditTarget.PROJECT,
		targetIdFromRequest: (request) => request.params.projectId,
	})
	exportProject(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('projectId') projectId: string,
		@Body({ schema: exportProjectSchema }) input: ExportProjectDto
	): Promise<ProjectFileDto> {
		return this.exports.export(authContext, projectId, input);
	}

	@Post(PROJECT_TRANSFER_ROUTE.PREVIEW)
	@ApiOperation({
		summary: 'Preview a project import',
		description: 'Reads an exported file without creating anything.',
		operationId: 'previewProjectImport',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: projectImportPreviewSchema,
	})
	@RequiredOrganizationPermissions({ projects: ['write'] })
	async previewProjectImport(
		@Body({ schema: importProjectSchema }) input: ImportProjectDto
	): Promise<ProjectImportPreviewDto> {
		return toProjectImportPreviewDto(await this.imports.open(input));
	}

	@Post(PROJECT_TRANSFER_ROUTE.IMPORT)
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Import a project',
		description:
			'Creates a project from an exported file. Nothing is deployed, and domains that are already in use are added switched off.',
		operationId: 'importProject',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: importedProjectSchema,
	})
	@RequiredOrganizationPermissions({
		projects: ['write'],
		environments: ['write'],
		services: ['write'],
		env_vars: ['write'],
		domains: ['write'],
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.PROJECT,
		targetIdFromResult: (result: ImportedProjectDto) => result.projectId,
	})
	async importProject(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: importProjectSchema }) input: ImportProjectDto
	): Promise<ImportedProjectDto> {
		await this.memberAccess.assertMayAddProjects(authContext);
		return this.imports.import(authContext, input);
	}
}
