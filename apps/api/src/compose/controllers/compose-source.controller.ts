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
	HttpStatus,
	Param,
	ParseEnumPipe,
	Put,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { AuditCompose } from '../decorators/audit-compose.decorator';
import { type ComposeDto, composeSchema } from '../dto/compose.dto';
import {
	type SaveComposeFileDto,
	type SaveComposeGitProviderSourceDto,
	type SaveComposeGitSourceDto,
	saveComposeFileSchema,
	saveComposeGitProviderSourceSchema,
	saveComposeGitSourceSchema,
} from '../dto/compose-source.dto';
import { ComposeAccessGuard } from '../guards/compose-access.guard';
import { ComposePresenter } from '../services/compose-presenter.service';
import { ComposeSourceEditor } from '../services/compose-source-editor.service';

@Controller('compose/:composeId')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ComposeSourceController {
	constructor(
		private readonly sources: ComposeSourceEditor,
		private readonly envVars: EnvVarAccessService,
		private readonly presenter: ComposePresenter
	) {}

	@Put('file')
	@ApiOperation({
		summary: 'Write the Compose file of a project',
		description:
			'Deploys the project from this content instead of a repository. The next deployment uses it.',
		operationId: 'saveComposeFile',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: composeSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditCompose(AuditAction.UPDATE)
	async saveFile(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('composeId') composeId: string,
		@Body({ schema: saveComposeFileSchema }) input: SaveComposeFileDto
	): Promise<ComposeDto> {
		await this.envVars.assertWritable(authContext, input.composeFile);
		return this.presenter.present(
			authContext,
			await this.sources.saveFile(authContext.organizationId, composeId, input)
		);
	}

	@Put('source/git')
	@ApiOperation({
		summary: 'Use a git repository address for a Compose project',
		description:
			'Deploys the Compose file of an HTTPS or SSH repository address, without a git provider.',
		operationId: 'saveComposeGitSource',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: composeSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditCompose(AuditAction.UPDATE)
	async saveGitSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('composeId') composeId: string,
		@Body({ schema: saveComposeGitSourceSchema }) input: SaveComposeGitSourceDto
	): Promise<ComposeDto> {
		return this.presenter.present(
			authContext,
			await this.sources.saveGit(authContext, composeId, input)
		);
	}

	@Delete('source/git-provider')
	@ApiOperation({
		summary: 'Disconnect the git repository of a Compose project',
		description:
			'Removes the saved repositories, branches and credentials references of every git source.',
		operationId: 'disconnectComposeGitSource',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: composeSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditCompose(AuditAction.UPDATE)
	async disconnectGitSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('composeId') composeId: string
	): Promise<ComposeDto> {
		return this.presenter.present(
			authContext,
			await this.sources.disconnectGit(authContext.organizationId, composeId)
		);
	}

	@Put('source/:provider')
	@ApiOperation({
		summary: 'Use a repository of a git provider for a Compose project',
		description:
			'Deploys the Compose file of a branch that a connected git provider can read.',
		operationId: 'saveComposeGitProviderSource',
	})
	@ApiParam({
		name: 'provider',
		enum: GitProviderType,
		enumName: 'GitProviderType',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: composeSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({
		services: ['write'],
		git_providers: ['read'],
	})
	@AuditCompose(AuditAction.UPDATE)
	async saveGitProviderSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('composeId') composeId: string,
		@Param('provider', new ParseEnumPipe(GitProviderType))
		provider: GitProviderType,
		@Body({ schema: saveComposeGitProviderSourceSchema })
		input: SaveComposeGitProviderSourceDto
	): Promise<ComposeDto> {
		return this.presenter.present(
			authContext,
			await this.sources.saveGitProvider(
				authContext,
				composeId,
				provider,
				input
			)
		);
	}
}
