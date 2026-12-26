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
	Get,
	HttpStatus,
	Param,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { DestinationAccessGuard } from '../../destination/guards/destination-access.guard';
import { ContractEndedAccess } from '../../organization/decorators/contract-ended-access.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type BackupFileListDto,
	backupFileListSchema,
	type DestinationFilesQueryDto,
	destinationFilesQuerySchema,
	toBackupFileListDto,
} from '../dto/backup.dto';
import { BackupFileService } from '../services/backup-file.service';

@Controller('destinations/:destinationId/files')
@ApiTags(OpenApiTag.BACKUPS)
@ApiErrorResponse()
export class DestinationFileController {
	constructor(private readonly files: BackupFileService) {}

	@Get()
	@ApiOperation({
		summary: 'List the files in a destination',
		description:
			'Lists the newest files in the bucket, to restore a backup whose database or service no longer exists. Members limited to some projects only see the folders of services they can open.',
		operationId: 'listDestinationFiles',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: backupFileListSchema })
	@UseGuards(DestinationAccessGuard)
	@RequiredOrganizationPermissions({
		destinations: ['read'],
		backups: ['read'],
	})
	@ContractEndedAccess()
	async listDestinationFiles(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('destinationId') destinationId: string,
		@Query({ schema: destinationFilesQuerySchema })
		query: DestinationFilesQueryDto
	): Promise<BackupFileListDto> {
		return toBackupFileListDto(
			await this.files.listReachable(authContext, destinationId, query.search)
		);
	}
}
