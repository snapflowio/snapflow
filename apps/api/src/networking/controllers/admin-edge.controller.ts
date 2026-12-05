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
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Patch,
	Post,
	Query,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiOperation,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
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
@ApiBearerAuth()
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
	updateStatus(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: updateEdgeStatusSchema }) input: UpdateEdgeStatusDto
	): Promise<EdgeDto> {
		return this.edgeService.updateStatus(id, input);
	}

	@Post(':id/enrollment-secret')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Fence Edge sessions and issue a new one-time enrollment secret',
		operationId: 'adminReissueEdgeEnrollmentSecret',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: edgeEnrollmentSecretSchema,
	})
	reissueEnrollmentSecret(
		@Param('id', ParseUUIDPipe) id: string
	): Promise<EdgeEnrollmentSecretDto> {
		return this.edgeService.reissueEnrollmentSecret(id);
	}

	@Delete(':id')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({ summary: 'Delete an Edge', operationId: 'adminDeleteEdge' })
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
		return this.edgeService.remove(id);
	}
}
