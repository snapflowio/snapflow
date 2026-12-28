/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { Controller, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { EraseOrderAccess } from '../decorators/erase-order-access.decorator';
import { MachineSessionGuard } from '../guards/machine-session.guard';
import { MachineRevocationService } from '../services/machine-revocation.service';

const WITHDRAWN_DESCRIPTION =
	'Snapflow withdrew the revocation or its erase order; the machine erases nothing more, keeps its workloads, volumes and keys and goes on serving';

const CONFIRM_REFUSED_DESCRIPTION = `machine_revocation_withdrawn: ${WITHDRAWN_DESCRIPTION}. machine_revocation_evacuating: the evacuation still makes progress, or no sanctions case is confirmed (not yet, or no longer); the machine erases nothing, keeps serving and asks again`;

@Controller('machines/revocation')
@ApiTags(OpenApiTag.MACHINES)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
@EraseOrderAccess()
export class MachineRevocationController {
	constructor(private readonly revocations: MachineRevocationService) {}

	@Post('confirm')
	@ApiOperation({
		summary:
			'Ask whether the machine may erase, and ask again immediately before erasing. Snapflow orders the erase by itself, also for a machine that never asks, only with a confirmed sanctions case and once the workloads and volumes of other organizations are moved off or saved, the evacuation made no progress Snapflow can see for two stall windows while the machine was connected, or its hard cap passed. The order stands only while a sanctions case of the organization stays confirmed: Snapflow withdraws it when none is, until the machine reported the erase',
		operationId: 'confirmMachineRevocation',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description:
			'The erase order stands right now; the machine restarts its service, which asks once more and then erases every workload, volume, image and cache before anything else starts',
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: CONFIRM_REFUSED_DESCRIPTION,
	})
	confirm(
		@IsMachineAuthContext() machineContext: MachineAuthContext
	): Promise<void> {
		return this.revocations.confirm(machineContext.machineId);
	}

	@Post('complete')
	@ApiOperation({
		summary:
			'Report that the machine erased its workloads and volumes after a confirmed revocation; Snapflow retires its identity so it must enroll again',
		operationId: 'completeMachineRevocation',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description:
			'The machine is revoked and its identity and sessions are retired',
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: WITHDRAWN_DESCRIPTION,
	})
	complete(
		@IsMachineAuthContext() machineContext: MachineAuthContext
	): Promise<void> {
		return this.revocations.complete(machineContext.machineId);
	}
}
