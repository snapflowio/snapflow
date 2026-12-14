/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	Body,
	Controller,
	Headers,
	HttpCode,
	HttpStatus,
	Post,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateSnapshotDto,
	createSnapshotSchema,
} from '../dto/create-snapshot.dto';
import {
	type SnapshotDto,
	snapshotSchema,
	toSnapshotDto,
} from '../dto/snapshot.dto';
import { SnapshotErrorCode } from '../enums/snapshot-error-code.enum';
import { SnapshotCreationService } from '../services/creation/snapshot-creation.service';

@Controller('snapshots')
@ApiTags(OpenApiTag.SNAPSHOTS)
@ApiErrorResponse()
export class SnapshotCreationController {
	constructor(
		private readonly snapshotCreation: SnapshotCreationService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Post()
	@HttpCode(HttpStatus.OK)
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Create a new snapshot',
		description:
			'Registers a snapshot from an image name or a build context and returns it immediately. Poll getSnapshot until its state is active, then create sandboxes from it; build_failed carries the reason in errorReason.',
		operationId: 'createSnapshot',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'The snapshot has been successfully created.',
		schema: snapshotSchema,
	})
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description: 'Bad request - Snapshots with tag ":latest" are not allowed',
	})
	@RequiredOrganizationPermissions({ snapshots: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.SNAPSHOT,
		targetIdFromResult: (result: SnapshotDto) => result?.id,
		requestMetadata: {
			body: (req: TypedRequest<CreateSnapshotDto>) => ({
				name: req.body?.name,
				imageName: req.body?.imageName,
				entrypoint: req.body?.entrypoint,
				cpu: req.body?.cpu,
				memory: req.body?.memory,
				disk: req.body?.disk,
				gpu: req.body?.gpu,
				gpuType: req.body?.gpuType,
				buildInfo: req.body?.buildInfo,
			}),
		},
	})
	async createSnapshot(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createSnapshotSchema })
		createSnapshotDto: CreateSnapshotDto,
		@Res({ passthrough: true }) response: Response
	): Promise<SnapshotDto> {
		if (createSnapshotDto.buildInfo) {
			if (createSnapshotDto.imageName) {
				throw new BadRequestException(
					apiError(
						SnapshotErrorCode.SOURCE_INVALID,
						'Send either an image name or build info, not both. Remove the image name to build from build info.'
					)
				);
			}
			if (createSnapshotDto.entrypoint) {
				throw new BadRequestException(
					apiError(
						SnapshotErrorCode.SOURCE_INVALID,
						'An entrypoint cannot be set when building from build info. Set the entrypoint in the Dockerfile instead.'
					)
				);
			}
		} else if (!createSnapshotDto.imageName) {
			throw new BadRequestException(
				apiError(
					SnapshotErrorCode.SOURCE_INVALID,
					'Send an image name or build info to create a snapshot.'
				)
			);
		}

		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/snapshots',
				fingerprintInput: createSnapshotDto,
			},
			async () => {
				const snapshot = createSnapshotDto.buildInfo
					? await this.snapshotCreation.createFromBuildInfo(
							authContext.organizationId,
							createSnapshotDto
						)
					: await this.snapshotCreation.createFromPull(
							authContext.organizationId,
							createSnapshotDto
						);
				return {
					body: toSnapshotDto(snapshot),
					status: HttpStatus.OK,
					resource: { type: AuditTarget.SNAPSHOT, id: snapshot.id },
				};
			}
		);
		if (result.replayed) {
			response.setHeader(CustomHeaders.IDEMPOTENCY_REPLAYED.name, 'true');
		}
		return result.body;
	}
}
