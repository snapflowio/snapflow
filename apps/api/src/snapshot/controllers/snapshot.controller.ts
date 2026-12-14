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
	Delete,
	Get,
	HttpStatus,
	NotFoundException,
	Param,
	ParseUUIDPipe,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Audit } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import { type UrlDto, urlSchema } from '../../common/dto/url.dto';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { AllowGeneralSnapshots } from '../decorators/allow-general-snapshots.decorator';
import {
	type ListSnapshotsQueryDto,
	listSnapshotsQuerySchema,
} from '../dto/list-snapshots-query.dto';
import {
	type SnapshotDto,
	type SnapshotPageDto,
	snapshotPageSchema,
	snapshotSchema,
	toSnapshotDto,
} from '../dto/snapshot.dto';
import { SnapshotErrorCode } from '../enums/snapshot-error-code.enum';
import { SnapshotAccessGuard } from '../guards/snapshot-access.guard';
import { SnapshotService } from '../services/snapshot.service';

@Controller('snapshots')
@ApiTags(OpenApiTag.SNAPSHOTS)
@ApiErrorResponse()
export class SnapshotController {
	constructor(private readonly snapshotService: SnapshotService) {}

	@Get(':id')
	@ApiOperation({
		summary: 'Get snapshot by ID or name',
		description: 'Returns the snapshot with its current state.',
		operationId: 'getSnapshot',
	})
	@ApiParam({
		name: 'id',
		description: 'Snapshot ID or name',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'The snapshot',
		schema: snapshotSchema,
	})
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description: 'Snapshot not found',
	})
	@UseGuards(SnapshotAccessGuard)
	@AllowGeneralSnapshots()
	@RequiredAnyOrganizationPermissions({
		snapshots: ['read', 'write', 'delete'],
	})
	async getSnapshot(
		@Param('id') snapshotIdOrName: string,
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<SnapshotDto> {
		const snapshot = await this.snapshotService.findAccessibleSnapshot(
			snapshotIdOrName,
			authContext.organizationId
		);
		return toSnapshotDto(snapshot);
	}

	@Delete(':id')
	@ApiOperation({
		summary: 'Delete snapshot',
		description:
			'Deletes the snapshot so no new sandbox can be created from it.',
		operationId: 'removeSnapshot',
	})
	@ApiParam({
		name: 'id',
		description: 'Snapshot ID',
	})
	@ApiResponse({
		status: HttpStatus.OK,
		description: 'Snapshot has been deleted',
	})
	@UseGuards(SnapshotAccessGuard)
	@RequiredOrganizationPermissions({ snapshots: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.SNAPSHOT,
		targetIdFromRequest: (req) => req.params.id,
	})
	async removeSnapshot(
		@Param('id', ParseUUIDPipe) snapshotId: string
	): Promise<void> {
		await this.snapshotService.removeSnapshot(snapshotId);
	}

	@Get()
	@ApiOperation({
		summary: 'List all snapshots',
		description:
			'Lists the snapshots available to the organization, one page at a time.',
		operationId: 'getAllSnapshots',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Paginated list of all snapshots',
		schema: snapshotPageSchema,
	})
	@RequiredAnyOrganizationPermissions({
		snapshots: ['read', 'write', 'delete'],
	})
	async getAllSnapshots(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listSnapshotsQuerySchema })
		queryParams: ListSnapshotsQueryDto
	): Promise<SnapshotPageDto> {
		const { cursor, limit, name, sort, order } = queryParams;

		const result = await this.snapshotService.getAllSnapshots(
			authContext.organizationId,
			limit,
			cursor,
			{ name },
			{ field: sort, direction: order }
		);

		return {
			...result,
			items: result.items.map(toSnapshotDto),
		};
	}

	@Get(':id/build-logs-url')
	@ApiOperation({
		summary: 'Get snapshot build logs URL',
		description: 'Returns a URL that serves the build logs of the snapshot.',
		operationId: 'getSnapshotBuildLogsUrl',
	})
	@ApiParam({
		name: 'id',
		description: 'Snapshot ID',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'The snapshot build logs URL',
		schema: urlSchema,
	})
	@UseGuards(SnapshotAccessGuard)
	@RequiredAnyOrganizationPermissions({
		snapshots: ['read', 'write', 'delete'],
	})
	async getSnapshotBuildLogsUrl(
		@Param('id') snapshotId: string
	): Promise<UrlDto> {
		const snapshot = await this.snapshotService.getSnapshot(snapshotId);

		if (!snapshot.buildInfo) {
			throw new NotFoundException(
				apiError(
					SnapshotErrorCode.BUILD_INFO_NOT_FOUND,
					`Snapshot ${snapshotId} was not built from build info, so it has none.`
				)
			);
		}

		const url = await this.snapshotService.getBuildLogsUrl(snapshot);
		return { url };
	}
}
