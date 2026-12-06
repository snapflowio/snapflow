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
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredAnyOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type ListSandboxesQueryDto,
	listSandboxesQuerySchema,
} from '../dto/list-sandboxes-query.dto';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import {
	type ListSandboxesResponseDto,
	listSandboxesResponseSchema,
} from '../dto/sandbox-list-item.dto';
import {
	type AwaitSandboxStateChangeQueryDto,
	awaitSandboxStateChangeQuerySchema,
} from '../dto/sandbox-state-change.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxService } from '../services/sandbox/sandbox.service';
import { SandboxSearchService } from '../services/sandbox/sandbox-search.service';
import { SandboxStateWaitService } from '../services/state/sandbox-state-wait.service';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxController {
	constructor(
		private readonly sandboxService: SandboxService,
		private readonly search: SandboxSearchService,
		private readonly stateWaits: SandboxStateWaitService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List sandboxes',
		description:
			'Lists the sandboxes of the organization with filtering and ordering. Results are eventually consistent, so a sandbox created a moment ago may appear shortly after.',
		operationId: 'listSandboxes',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: listSandboxesResponseSchema,
	})
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async listSandboxes(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listSandboxesQuerySchema }) query: ListSandboxesQueryDto
	): Promise<ListSandboxesResponseDto> {
		return this.search.search(authContext.organizationId, query);
	}

	@Get(':sandboxIdOrName')
	@ApiOperation({
		summary: 'Get sandbox details',
		description:
			'Returns the sandbox with its current state. When the state is error or build_failed, errorReason explains why.',
		operationId: 'getSandbox',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiQuery({
		name: 'verbose',
		required: false,
		type: Boolean,
		description: 'Include verbose output',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Sandbox details',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async getSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string
	): Promise<SandboxDto> {
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId
		);

		return toSandboxDto(sandbox);
	}

	@Get(':sandboxIdOrName/state-change')
	@ApiOperation({
		summary: 'Wait for the state of a sandbox to change',
		description:
			'Returns the sandbox as soon as its state differs from the observed state, or unchanged once the wait elapses.',
		operationId: 'awaitSandboxStateChange',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Sandbox details',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async awaitSandboxStateChange(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Query({ schema: awaitSandboxStateChangeQuerySchema })
		query: AwaitSandboxStateChangeQueryDto
	): Promise<SandboxDto> {
		const sandbox = await this.stateWaits.awaitChange(
			sandboxIdOrName,
			authContext.organizationId,
			query.observedState,
			query.waitSeconds
		);
		return toSandboxDto(sandbox);
	}
}
