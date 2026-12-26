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
	NotFoundException,
	Param,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import {
	type LogQuery,
	logQuerySchema,
} from '@snapflow/schemas/log/schemas/log-query.schema';
import {
	type MetricQuery,
	metricQuerySchema,
} from '@snapflow/schemas/metric/schemas/metric-query.schema';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { type LogLinesDto, logLinesSchema } from '../../log/dto/log-line.dto';
import { LogErrorCode } from '../../log/enums/log-error-code.enum';
import { LogReaderService } from '../../log/services/log-reader.service';
import {
	type WorkloadMetricsDto,
	workloadMetricsSchema,
} from '../../metric/dto/workload-metrics.dto';
import { MetricReaderService } from '../../metric/services/metric-reader.service';
import { RequiredAnyOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxService } from '../services/core/sandbox.service';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxTelemetryController {
	constructor(
		private readonly sandboxes: SandboxService,
		private readonly logs: LogReaderService,
		private readonly metrics: MetricReaderService
	) {}

	@Get(':sandboxIdOrName/logs')
	@ApiOperation({
		summary: 'Read sandbox logs',
		description:
			'Returns the most recent output lines of the sandbox entrypoint, filtered by container, age and text.',
		operationId: 'getSandboxLogs',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: logLinesSchema })
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async getLogs(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Query({ schema: logQuerySchema }) query: LogQuery
	): Promise<LogLinesDto> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId,
			true
		);
		return this.logs.read(
			{ kind: LogSourceKind.WORKLOAD, id: sandbox.workload.id },
			query
		);
	}

	@Get(':sandboxIdOrName/build-logs')
	@ApiOperation({
		summary: 'Read sandbox build logs',
		description:
			'Returns the output of the latest image build of a sandbox created from a declarative image.',
		operationId: 'getSandboxBuildLogs',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: logLinesSchema })
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async getBuildLogs(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Query({ schema: logQuerySchema }) query: LogQuery
	): Promise<LogLinesDto> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId,
			true
		);
		const buildReference = sandbox.workload.buildInfo?.snapshotRef;
		if (!buildReference) {
			throw new NotFoundException(
				apiError(
					LogErrorCode.BUILD_LOGS_NOT_FOUND,
					'This sandbox was not built from a declarative image, so it has no build logs.'
				)
			);
		}
		return this.logs.readBuild(buildReference, query);
	}

	@Get(':sandboxIdOrName/metrics')
	@ApiOperation({
		summary: 'Read sandbox metrics',
		description:
			'Returns CPU, memory, block IO and network samples of every container of the sandbox.',
		operationId: 'getSandboxMetrics',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: workloadMetricsSchema })
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async getMetrics(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Query({ schema: metricQuerySchema }) query: MetricQuery
	): Promise<WorkloadMetricsDto> {
		const { workload } = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId,
			true
		);
		return this.metrics.read([workload], query);
	}
}
