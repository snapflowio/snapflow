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
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { scopedProjectIds } from '../../organization/utils/project-scope.util';
import {
	type CreateTagDto,
	createTagSchema,
	type TagDto,
	type TagListItemDto,
	tagListItemSchema,
	tagSchema,
	toTagDto,
	toTagListItemDto,
	type UpdateTagDto,
	updateTagSchema,
} from '../dto/tag.dto';
import { TagAccessGuard } from '../guards/tag-access.guard';
import type { TagUsage, TagUsageScope } from '../queries/tag-usage.query';
import { TagService } from '../services/tag.service';

const UNUSED_TAG: TagUsage = { projectCount: 0, serviceCount: 0 };

@Controller('tags')
@ApiTags(OpenApiTag.TAGS)
@ApiErrorResponse()
export class TagController {
	constructor(
		private readonly tags: TagService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List tags',
		description:
			'Lists the tags of the organization by name, with how many of the projects and services the caller can access use each tag.',
		operationId: 'listTags',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: tagListItemSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ projects: ['read'] })
	async listTags(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<TagListItemDto[]> {
		const [tags, scope] = await Promise.all([
			this.tags.list(authContext.organizationId),
			this.usageScope(authContext),
		]);
		const usage = await this.tags.usage(authContext.organizationId, scope);
		return tags.map((tag) =>
			toTagListItemDto(tag, usage.get(tag.id) ?? UNUSED_TAG)
		);
	}

	@Get(':tagId')
	@ApiOperation({ summary: 'Get a tag', operationId: 'getTag' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: tagSchema })
	@UseGuards(TagAccessGuard)
	@RequiredOrganizationPermissions({ projects: ['read'] })
	async getTag(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('tagId') tagId: string
	): Promise<TagDto> {
		return toTagDto(await this.tags.findOne(authContext.organizationId, tagId));
	}

	@Post()
	@ApiOperation({ summary: 'Create a tag', operationId: 'createTag' })
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: tagSchema })
	@RequiredOrganizationPermissions({ projects: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.TAG,
		targetIdFromResult: (result: TagDto) => result.id,
	})
	async createTag(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createTagSchema }) input: CreateTagDto
	): Promise<TagDto> {
		return toTagDto(await this.tags.create(authContext.organizationId, input));
	}

	@Patch(':tagId')
	@ApiOperation({
		summary: 'Update a tag',
		description:
			'Renames or recolors the tag. Refused when a project or service the caller cannot access uses it.',
		operationId: 'updateTag',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: tagSchema })
	@UseGuards(TagAccessGuard)
	@RequiredOrganizationPermissions({ projects: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.TAG,
		targetIdFromRequest: (request) => request.params.tagId,
	})
	async updateTag(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('tagId') tagId: string,
		@Body({ schema: updateTagSchema }) input: UpdateTagDto
	): Promise<TagDto> {
		return toTagDto(
			await this.tags.update(
				authContext.organizationId,
				tagId,
				input,
				await this.usageScope(authContext)
			)
		);
	}

	@Delete(':tagId')
	@ApiOperation({
		summary: 'Delete a tag',
		description:
			'Deletes the tag and removes it from every project and service. Refused when a project or service the caller cannot access uses it.',
		operationId: 'deleteTag',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Tag deleted',
	})
	@UseGuards(TagAccessGuard)
	@RequiredOrganizationPermissions({ projects: ['write'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.TAG,
		targetIdFromRequest: (request) => request.params.tagId,
	})
	async deleteTag(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('tagId') tagId: string
	): Promise<void> {
		await this.tags.remove(
			authContext.organizationId,
			tagId,
			await this.usageScope(authContext)
		);
	}

	private async usageScope(
		authContext: OrganizationAuthContext
	): Promise<TagUsageScope> {
		const [scope, serviceIds] = await Promise.all([
			this.memberAccess.scopeOf(authContext),
			this.memberAccess.scopedServiceIds(authContext),
		]);
		return { projectIds: scopedProjectIds(scope), serviceIds };
	}
}
