/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { WORKLOAD_STATE_WAKE_TOPIC } from '../../../workload/constants/workload-state-wait.constants';
import type { WorkloadState } from '../../../workload/enums/workload-state.enum';
import type { Sandbox } from '../../entities/sandbox.entity';
import { sandboxResponseState } from '../../utils/sandbox-response-state.util';
import { SandboxService } from './sandbox.service';

const RETURN_DESTROYED = true;

@Injectable()
export class SandboxStateWaitService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxService: SandboxService,
		private readonly wakes: ControlWakeService
	) {}

	async awaitChange(
		sandboxIdOrName: string,
		organizationId: string,
		observedState: WorkloadState,
		waitSeconds: number
	): Promise<Sandbox> {
		const requested = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		if (
			sandboxResponseState(requested) !== observedState ||
			waitSeconds === 0 ||
			this.wakes.isStopping()
		) {
			return requested;
		}
		const wakeVersion = this.wakes.capture(
			WORKLOAD_STATE_WAKE_TOPIC,
			requested.workload.id
		);
		const current = await this.reload(requested);
		if (sandboxResponseState(current) !== observedState) return current;
		const signal = scopedAbortSignal();
		await this.wakes.waitForChange(
			WORKLOAD_STATE_WAKE_TOPIC,
			requested.workload.id,
			wakeVersion,
			waitSeconds * MILLISECONDS_PER_SECOND,
			signal
		);
		return signal?.aborted ? current : this.reload(requested);
	}

	private reload(sandbox: Sandbox): Promise<Sandbox> {
		return this.sandboxService.findOneByIdOrName(
			sandbox.id,
			sandbox.organizationId,
			RETURN_DESTROYED,
			this.entityManager.fork()
		);
	}
}
