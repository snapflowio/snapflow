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
	Param,
	ParseUUIDPipe,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	type LogQuery,
	logQuerySchema,
} from '@snapflow/schemas/log/schemas/log-query.schema';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { type LogLinesDto, logLinesSchema } from '../../log/dto/log-line.dto';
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
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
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

	@Get(':id/build-logs')
	@ApiOperation({
		summary: 'Read snapshot build logs',
		description:
			'Returns the output lines of the latest build of the snapshot, filtered by age and text.',
		operationId: 'getSnapshotBuildLogs',
	})
	@ApiParam({
		name: 'id',
		description: 'Snapshot ID',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'The snapshot build log lines',
		schema: logLinesSchema,
	})
	@UseGuards(SnapshotAccessGuard)
	@RequiredAnyOrganizationPermissions({
		snapshots: ['read', 'write', 'delete'],
	})
	getSnapshotBuildLogs(
		@Param('id', ParseUUIDPipe) snapshotId: string,
		@Query({ schema: logQuerySchema }) query: LogQuery
	): Promise<LogLinesDto> {
		return this.snapshotService.getBuildLogs(snapshotId, query);
	}
}
