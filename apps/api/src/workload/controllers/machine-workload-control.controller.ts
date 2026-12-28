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
	Get,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { ActiveMachineSession } from '../../machine/decorators/machine-session.decorator';
import {
	type WorkloadObservedStatusReport,
	type WorkloadObservedStatusReportResult,
	workloadObservedStatusReportResultSchema,
	workloadObservedStatusReportSchema,
} from '../../machine/dto/contract/workload-observed-status.dto';
import {
	type WorkloadSecrets,
	workloadSecretsSchema,
} from '../../machine/dto/contract/workload-secrets.dto';
import {
	type AcceptedMachineUsageReceiptDto,
	acceptedMachineUsageReceiptSchema,
	type MachineReportablePlacementPageDto,
	type MachineUsageReceiptDto,
	machineReportablePlacementPageSchema,
	machineUsageReceiptSchema,
} from '../../machine/dto/machine-usage.dto';
import {
	type MachineWorkloadSecretsQueryDto,
	machineWorkloadSecretsQuerySchema,
} from '../../machine/dto/machine-workload-control.dto';
import type { MachineSession } from '../../machine/entities/machine-session.entity';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import { MachineWorkloadSecretsService } from '../../machine/services/desired-state/machine-workload-secrets.service';
import { MachineUsageService } from '../../machine/services/usage/machine-usage.service';
import { WorkloadObservedStatusService } from '../services/state/workload-observed-status.service';

@Controller('machines/workloads')
@ApiTags(OpenApiTag.MACHINE_WORKLOAD_CONTROL)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineWorkloadControlController {
	constructor(
		private readonly observedStatus: WorkloadObservedStatusService,
		private readonly secrets: MachineWorkloadSecretsService,
		private readonly machineUsageService: MachineUsageService
	) {}

	@Post('observed-status')
	@ApiOperation({
		summary: 'Report the observed status of the workloads on the machine',
		operationId: 'reportMachineObservedStatus',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: workloadObservedStatusReportResultSchema,
	})
	reportObservedStatus(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Body({ schema: workloadObservedStatusReportSchema })
		report: WorkloadObservedStatusReport
	): Promise<WorkloadObservedStatusReportResult> {
		return this.observedStatus.report(
			machineContext.machineId,
			session,
			report
		);
	}

	@Get('usage/placements')
	@ApiOperation({
		summary: 'List active and recently released placements for usage evidence',
		operationId: 'listMachineUsagePlacements',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineReportablePlacementPageSchema,
	})
	listUsagePlacements(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<MachineReportablePlacementPageDto> {
		return this.machineUsageService.listReportablePlacements(
			machineContext.machineId,
			query.limit,
			query.cursor
		);
	}

	@Post('usage/receipts')
	@ApiOperation({
		summary: 'Submit signed cumulative usage evidence for a placement',
		operationId: 'submitMachineUsageReceipt',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: acceptedMachineUsageReceiptSchema,
	})
	submitUsageReceipt(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Body({ schema: machineUsageReceiptSchema }) input: MachineUsageReceiptDto
	): Promise<AcceptedMachineUsageReceiptDto> {
		return this.machineUsageService.record(
			machineContext.machineId,
			session,
			input
		);
	}

	@Get(':workloadId/secrets')
	@ApiOperation({
		summary:
			'Read the secrets of the workload generation the machine converges',
		operationId: 'getMachineWorkloadSecrets',
	})
	@ApiParam({ name: 'workloadId', description: 'ID of the workload' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: workloadSecretsSchema,
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: 'The assignment or spec generation is not current',
	})
	getSecrets(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Param('workloadId', ParseUUIDPipe) workloadId: string,
		@Query({ schema: machineWorkloadSecretsQuerySchema })
		query: MachineWorkloadSecretsQueryDto
	): Promise<WorkloadSecrets> {
		return this.secrets.deliver(
			machineContext.machineId,
			session,
			workloadId,
			query
		);
	}
}
