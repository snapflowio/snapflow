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
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ServiceAccessGuard } from '../../service/guards/service-access.guard';
import {
	type RepositoryDirectoryDto,
	type RepositoryFileDto,
	type RepositoryFileQuery,
	type RepositoryTreeQuery,
	repositoryDirectorySchema,
	repositoryFileQuerySchema,
	repositoryFileSchema,
	repositoryTreeQuerySchema,
	toRepositoryDirectoryDto,
	toRepositoryFileDto,
} from '../dto/repository-browser.dto';
import { RepositoryBrowserService } from '../services/repository-browser.service';

@Controller('services/:serviceId/repository')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class RepositoryBrowserController {
	constructor(
		private readonly browser: RepositoryBrowserService,
		private readonly envVars: EnvVarAccessService
	) {}

	@Get('tree')
	@ApiOperation({
		summary: 'List a directory of the source repository',
		description:
			'Lists one directory of the git repository the service deploys from, at the latest commit of its branch. The first request for a repository without a connected git provider can take a minute.',
		operationId: 'getServiceRepositoryTree',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: repositoryDirectorySchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	async getServiceRepositoryTree(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Query({ schema: repositoryTreeQuerySchema }) query: RepositoryTreeQuery
	): Promise<RepositoryDirectoryDto> {
		return toRepositoryDirectoryDto(
			await this.browser.directory(
				authContext.organizationId,
				serviceId,
				query.path
			)
		);
	}

	@Get('file')
	@ApiOperation({
		summary: 'Read a file of the source repository',
		description:
			'Returns the content of one file of the git repository the service deploys from, together with the patch the service has for it. Reading the content needs permission to read environment variables.',
		operationId: 'getServiceRepositoryFile',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: repositoryFileSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	async getServiceRepositoryFile(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Query({ schema: repositoryFileQuerySchema }) query: RepositoryFileQuery
	): Promise<RepositoryFileDto> {
		const contentReadable = await this.envVars.canRead(authContext);
		return toRepositoryFileDto(
			await this.browser.file(
				authContext.organizationId,
				serviceId,
				query.path,
				contentReadable
			),
			contentReadable
		);
	}
}
