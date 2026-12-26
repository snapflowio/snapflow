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
	ParseUUIDPipe,
	Patch,
	Post,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type CreateEdgeDto,
	type CreateEdgeResponseDto,
	createEdgeResponseSchema,
	createEdgeSchema,
	type EdgeDto,
	type EdgeEnrollmentSecretDto,
	type EdgePageDto,
	edgeEnrollmentSecretSchema,
	edgePageSchema,
	edgeSchema,
	type UpdateEdgeStatusDto,
	updateEdgeStatusSchema,
} from '../dto/edge.dto';
import { EdgeService } from '../services/edge/edge.service';

@Controller('admin/edges')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminEdgeController {
	constructor(private readonly edgeService: EdgeService) {}

	@Post()
	@ApiOperation({
		summary: 'Create an Edge and issue its one-time enrollment secret',
		operationId: 'adminCreateEdge',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: createEdgeResponseSchema,
	})
	@Audit<CreateEdgeResponseDto>({
		action: AuditAction.CREATE,
		targetType: AuditTarget.EDGE,
		targetIdFromResult: (edge) => edge.id,
		requestMetadata: {
			body: (request: TypedRequest<CreateEdgeDto>) => ({
				name: request.body?.name,
				publicHost: request.body?.publicHost,
			}),
		},
	})
	create(
		@Body({ schema: createEdgeSchema }) input: CreateEdgeDto
	): Promise<CreateEdgeResponseDto> {
		return this.edgeService.create(input);
	}

	@Get()
	@ApiOperation({ summary: 'List Edges', operationId: 'adminListEdges' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: edgePageSchema })
	findAll(
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<EdgePageDto> {
		return this.edgeService.findAll(query.limit, query.cursor);
	}

	@Patch(':id/status')
	@ApiOperation({
		summary: 'Set Edge lifecycle status',
		operationId: 'adminUpdateEdgeStatus',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: edgeSchema })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.EDGE,
		targetIdFromRequest: (request) => request.params.id,
		requestMetadata: {
			body: (request: TypedRequest<UpdateEdgeStatusDto>) => ({
				status: request.body?.status,
			}),
		},
	})
	updateStatus(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: updateEdgeStatusSchema }) input: UpdateEdgeStatusDto
	): Promise<EdgeDto> {
		return this.edgeService.updateStatus(id, input);
	}

	@Post(':id/enrollment-secret')
	@ApiOperation({
		summary: 'Fence Edge sessions and issue a new one-time enrollment secret',
		operationId: 'adminReissueEdgeEnrollmentSecret',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: edgeEnrollmentSecretSchema,
	})
	@Audit({
		action: AuditAction.ROTATE_SECRET,
		targetType: AuditTarget.EDGE,
		targetIdFromRequest: (request) => request.params.id,
	})
	reissueEnrollmentSecret(
		@Param('id', ParseUUIDPipe) id: string
	): Promise<EdgeEnrollmentSecretDto> {
		return this.edgeService.reissueEnrollmentSecret(id);
	}

	@Delete(':id')
	@ApiOperation({ summary: 'Delete an Edge', operationId: 'adminDeleteEdge' })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.EDGE,
		targetIdFromRequest: (request) => request.params.id,
	})
	remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
		return this.edgeService.remove(id);
	}
}
