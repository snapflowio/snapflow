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
	Post,
	Put,
	Query,
	Res,
	StreamableFile,
} from '@nestjs/common';
import {
	ApiOperation,
	ApiProduces,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Response } from 'express';
import { Audit } from '../../audit/decorators/audit.decorator';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { type ComposeDto, composeSchema } from '../../compose/dto/compose.dto';
import { ComposePresenter } from '../../compose/services/compose-presenter.service';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { TEMPLATE_LOGO, TEMPLATE_ROUTE } from '../constants/template.constants';
import {
	type DeployTemplateDto,
	deployTemplateSchema,
	type ListTemplatesQueryDto,
	listTemplatesQuerySchema,
	type TemplateDto,
	type TemplateLogoQueryDto,
	type TemplateSummaryDto,
	type TemplateTagDto,
	templateLogoQuerySchema,
	templateSchema,
	templateSummarySchema,
	templateTagSchema,
	toTemplateDto,
	toTemplateSummaryDto,
} from '../dto/template.dto';
import { TemplateBookmarkService } from '../services/template-bookmark.service';
import { TemplateCatalogService } from '../services/template-catalog.service';
import { TemplateDeployService } from '../services/template-deploy.service';

@Controller(TEMPLATE_ROUTE.ROOT)
@ApiTags(OpenApiTag.TEMPLATES)
@ApiErrorResponse()
export class TemplateController {
	constructor(
		private readonly catalog: TemplateCatalogService,
		private readonly bookmarks: TemplateBookmarkService,
		private readonly deployments: TemplateDeployService,
		private readonly memberAccess: MemberAccessService,
		private readonly presenter: ComposePresenter
	) {}

	@Get()
	@ApiOperation({
		summary: 'List templates',
		description:
			'Lists the templates of the catalog, best name matches first, then by name.',
		operationId: 'listTemplates',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: templateSummarySchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ templates: ['read'] })
	async listTemplates(
		@IsOrganizationAuthContext() { userId }: OrganizationAuthContext,
		@Query({ schema: listTemplatesQuerySchema })
		{ search, tags, bookmarked }: ListTemplatesQueryDto
	): Promise<TemplateSummaryDto[]> {
		const bookmarkedIds = await this.bookmarks.templateIds(userId);
		return this.catalog
			.list({
				text: search?.toLowerCase() ?? null,
				tags: tags?.length ? new Set(tags) : null,
				ids: bookmarked ? bookmarkedIds : null,
			})
			.map((template) =>
				toTemplateSummaryDto(
					template,
					bookmarkedIds.has(template.blueprint.meta.id)
				)
			);
	}

	@Get(TEMPLATE_ROUTE.TAGS)
	@ApiOperation({
		summary: 'List template tags',
		description:
			'Lists the tags of the catalog by name, with how many templates have each tag.',
		operationId: 'listTemplateTags',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: templateTagSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ templates: ['read'] })
	listTemplateTags(): readonly TemplateTagDto[] {
		return this.catalog.tags();
	}

	@Get(TEMPLATE_ROUTE.TEMPLATE)
	@ApiOperation({
		summary: 'Get a template',
		description:
			'Returns the template with its Compose file, template.toml, instructions, services and domains.',
		operationId: 'getTemplate',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: templateSchema })
	@RequiredOrganizationPermissions({ templates: ['read'] })
	async getTemplate(
		@IsOrganizationAuthContext() { userId }: OrganizationAuthContext,
		@Param('templateId') templateId: string
	): Promise<TemplateDto> {
		const template = this.catalog.require(templateId);
		return toTemplateDto(
			template,
			await this.bookmarks.isBookmarked(userId, templateId)
		);
	}

	@Get(TEMPLATE_ROUTE.LOGO)
	@PublicEndpoint()
	@SkipThrottle({
		[RateLimitThrottler.ANONYMOUS]: true,
		[RateLimitThrottler.AUTHENTICATED]: true,
	})
	@ApiOperation({
		summary: 'Get the logo of a template',
		description:
			'Returns the logo image. Show it only in an img element: SVG logos come from the catalog and are not trusted.',
		operationId: 'getTemplateLogo',
	})
	@ApiProduces(...new Set(Object.values(TEMPLATE_LOGO.CONTENT_TYPES)))
	@ApiResponse({
		status: HttpStatus.OK,
		schema: { type: 'string', format: 'binary' },
	})
	getTemplateLogo(
		@Param('templateId') templateId: string,
		@Query({ schema: templateLogoQuerySchema })
		{ variant }: TemplateLogoQueryDto,
		@Res({ passthrough: true }) response: Response
	): StreamableFile {
		const logo = this.catalog.logo(templateId, variant);
		response.set(TEMPLATE_LOGO.HEADERS);
		return logo;
	}

	@Put(TEMPLATE_ROUTE.BOOKMARK)
	@ApiOperation({
		summary: 'Bookmark a template',
		description: 'Adds the template to your bookmarks.',
		operationId: 'bookmarkTemplate',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Template bookmarked',
	})
	@RequiredOrganizationPermissions({ templates: ['read'] })
	bookmarkTemplate(
		@IsOrganizationAuthContext() { userId }: OrganizationAuthContext,
		@Param('templateId') templateId: string
	): Promise<void> {
		return this.bookmarks.add(userId, templateId);
	}

	@Delete(TEMPLATE_ROUTE.BOOKMARK)
	@ApiOperation({
		summary: 'Remove a template bookmark',
		description: 'Removes the template from your bookmarks.',
		operationId: 'unbookmarkTemplate',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Bookmark removed',
	})
	@RequiredOrganizationPermissions({ templates: ['read'] })
	unbookmarkTemplate(
		@IsOrganizationAuthContext() { userId }: OrganizationAuthContext,
		@Param('templateId') templateId: string
	): Promise<void> {
		return this.bookmarks.remove(userId, templateId);
	}

	@Post(TEMPLATE_ROUTE.DEPLOY)
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Create a Compose project from a template',
		description:
			'Creates a Compose project in an environment with the Compose file, variables, file mounts and generated domains of the template. Generated passwords and secrets are stored once in its variables. Nothing is deployed until you deploy the project.',
		operationId: 'deployTemplate',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: composeSchema })
	@RequiredOrganizationPermissions({
		templates: ['read'],
		services: ['write'],
		env_vars: ['write'],
		domains: ['write'],
	})
	@Audit({
		action: AuditAction.DEPLOY,
		targetType: AuditTarget.TEMPLATE,
		targetIdFromRequest: (request) => request.params.templateId,
		resultMetadata: { serviceId: (result: ComposeDto) => result.id },
	})
	async deployTemplate(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('templateId') templateId: string,
		@Body({ schema: deployTemplateSchema }) input: DeployTemplateDto
	): Promise<ComposeDto> {
		return this.presenter.present(
			authContext,
			await this.deployments.deploy(
				authContext,
				templateId,
				input,
				await this.memberAccess.scopeOf(authContext)
			)
		);
	}
}
