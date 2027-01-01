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
	NotFoundException,
	UnprocessableEntityException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	applyPlacement,
	placementRequest,
} from '../../placement/utils/workload-placement.util';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadErrorCode } from '../../workload/enums/workload-error-code.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { StateChangeInProgressException } from '../../workload/exceptions/state-change-in-progress.exception';
import { assertWorkloadCopyAllowed } from '../../workload/utils/state/abuse-hold.util';
import type { ForkSandboxDto } from '../dto/fork-sandbox.dto';
import { SandboxErrorCode } from '../enums/sandbox-error-code.enum';

export function buildForkedWorkload(
	source: Workload,
	organizationId: string,
	name: ForkSandboxDto['name']
): Workload {
	const forked = new Workload({ ownerKind: WorkloadOwnerKind.SANDBOX, name });
	forked.locateOn(source, source.machineRuntime);
	forked.organizationId = organizationId;
	forked.mode = source.mode;
	forked.capabilities = [...source.capabilities];
	forked.snapshot = source.snapshot;
	forked.sourceImage = source.sourceImage;
	forked.osUser = source.osUser;
	forked.env = { ...source.env };
	forked.processSettings = source.processSettings;
	forked.entrypoint = source.entrypoint;
	forked.cpu = source.cpu;
	forked.cpuClass = source.cpuClass;
	forked.mem = source.mem;
	forked.disk = source.disk;
	forked.gpu = source.gpu;
	forked.gpuType = source.gpuType ?? null;
	forked.networkBlockAll = source.networkBlockAll;
	forked.networkAllowList = source.networkAllowList;
	forked.domainAllowList = source.domainAllowList;
	forked.egressBandwidthBps = source.egressBandwidthBps;
	forked.machineId = source.machineId;
	applyPlacement(forked, { request: placementRequest(source) });
	forked.pending = true;
	forked.state = WorkloadState.CREATING;
	return forked;
}

export function forkSourceMachineId(
	sourceSandbox: Workload,
	usesSecrets: boolean
): string {
	assertWorkloadCopyAllowed(sourceSandbox);
	const requiredSourceState = usesSecrets
		? WorkloadState.STOPPED
		: WorkloadState.STARTED;
	if (sourceSandbox.state !== requiredSourceState) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.STATE_INVALID,
				usesSecrets
					? 'A sandbox with managed secrets must be stopped before it is forked. Stop the sandbox, then fork it.'
					: 'Only a started sandbox can be forked. Start the sandbox, then fork it.'
			)
		);
	}
	if (sourceSandbox.pending) {
		throw new StateChangeInProgressException();
	}
	if (!sourceSandbox.machineId) {
		throw new NotFoundException(
			apiError(
				WorkloadErrorCode.NOT_PLACED,
				`Sandbox ${sourceSandbox.id} is not placed on a machine. Start the sandbox, then try again.`
			)
		);
	}
	if (sourceSandbox.volumes.length > 0) {
		throw new UnprocessableEntityException(
			apiError(
				SandboxErrorCode.FORK_NOT_SUPPORTED,
				'A sandbox with attached volumes cannot be forked. Create a new sandbox and attach the volumes to it instead.'
			)
		);
	}
	if (sourceSandbox.gpu > 0) {
		throw new UnprocessableEntityException(
			apiError(
				SandboxErrorCode.FORK_NOT_SUPPORTED,
				'GPU sandboxes cannot be forked. Create a new sandbox from a snapshot instead.'
			)
		);
	}
	return sourceSandbox.machineId;
}
