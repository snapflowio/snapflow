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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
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
import {
	type SnapshotDto,
	snapshotSchema,
	toSnapshotDto,
} from '../dto/snapshot.dto';
import { SnapshotAccessGuard } from '../guards/snapshot-access.guard';
import { SnapshotStateService } from '../services/snapshot-state.service';

@Controller('snapshots')
@ApiTags(OpenApiTag.SNAPSHOTS)
@ApiErrorResponse()
export class SnapshotStateController {
	constructor(private readonly snapshotState: SnapshotStateService) {}

	@Post(':id/activate')
	@ApiOperation({
		summary: 'Activate a snapshot',
		description:
			'Makes an inactive snapshot available for new sandboxes again.',
		operationId: 'activateSnapshot',
	})
	@ApiParam({
		name: 'id',
		description: 'Snapshot ID',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'The snapshot has been successfully activated.',
		schema: snapshotSchema,
	})
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description:
			'Bad request - Snapshot is already active, not in inactive state, or has associated snapshot machines',
	})
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description: 'Snapshot not found',
	})
	@UseGuards(SnapshotAccessGuard)
	@RequiredOrganizationPermissions({ snapshots: ['write'] })
	@Audit({
		action: AuditAction.ACTIVATE,
		targetType: AuditTarget.SNAPSHOT,
		targetIdFromRequest: (req) => req.params.id,
	})
	async activateSnapshot(
		@Param('id', ParseUUIDPipe) snapshotId: string,
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<SnapshotDto> {
		const snapshot = await this.snapshotState.activateSnapshot(
			snapshotId,
			authContext.organizationId
		);
		return toSnapshotDto(snapshot);
	}

	@Post(':id/deactivate')
	@ApiOperation({
		summary: 'Deactivate a snapshot',
		description: 'Keeps the snapshot but stops new sandboxes from using it.',
		operationId: 'deactivateSnapshot',
	})
	@ApiParam({
		name: 'id',
		description: 'Snapshot ID',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'The snapshot has been successfully deactivated.',
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: 'The snapshot is being created or removed',
	})
	@UseGuards(SnapshotAccessGuard)
	@RequiredOrganizationPermissions({ snapshots: ['write'] })
	@Audit({
		action: AuditAction.DEACTIVATE,
		targetType: AuditTarget.SNAPSHOT,
		targetIdFromRequest: (req) => req.params.id,
	})
	async deactivateSnapshot(
		@Param('id', ParseUUIDPipe) snapshotId: string
	): Promise<void> {
		await this.snapshotState.deactivateSnapshot(snapshotId);
	}
}
