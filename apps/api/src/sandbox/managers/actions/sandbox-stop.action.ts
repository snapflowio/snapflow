/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { CONVERGENCE_TIMEOUT_MINUTES } from '../../../machine/constants/machine-desired-state.constants';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { MACHINE_UNAVAILABLE_GRACE_MILLISECONDS } from '../../constants/sandbox.constants';
import { GRACEFUL_STOP } from '../../constants/sandbox-stop.constants';
import type { SandboxStopRequest } from '../../dto/stop-sandbox-query.dto';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxDesiredState } from '../../enums/sandbox-desired-state.enum';
import { SandboxLifecycle } from '../../enums/sandbox-lifecycle.enum';
import { SandboxState } from '../../enums/sandbox-state.enum';
import {
	type RuntimeIntentSource,
	SandboxRepository,
} from '../../repositories/sandbox.repository';
import {
	DONT_SYNC_AGAIN,
	machineSilent,
	SandboxAction,
	SyncState,
} from './sandbox.action';

const STOPPABLE_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.STARTED,
	SandboxState.PAUSED,
]);

const SILENT_MACHINE_STOP_STATES: ReadonlySet<SandboxState> = new Set([
	...STOPPABLE_STATES,
	SandboxState.STOPPING,
	SandboxState.RESIZING,
]);

const PAUSED_INTENT: RuntimeIntentSource = {
	lifecycle: SandboxLifecycle.PAUSED,
};

function stoppedIntent(stop: SandboxStopRequest): RuntimeIntentSource {
	return {
		lifecycle: SandboxLifecycle.STOPPED,
		directives: {
			forceStop: stop.force,
			stopGracePeriodSeconds: stop.gracePeriodSeconds,
		},
	};
}

@Injectable()
export class SandboxStopAction extends SandboxAction {
	constructor(
		protected readonly machineService: MachineService,
		protected readonly sandboxRepository: SandboxRepository
	) {
		super(machineService, sandboxRepository);
	}

	async run(
		sandbox: Sandbox,
		stop: SandboxStopRequest = GRACEFUL_STOP
	): Promise<SyncState> {
		if (!sandbox.machineId) {
			await this.updateSandboxState(sandbox, { state: SandboxState.STOPPED });
			return DONT_SYNC_AGAIN;
		}
		if (sandbox.state === SandboxState.RESTORING) {
			return this.expireStalledMigration(sandbox);
		}
		if (!SILENT_MACHINE_STOP_STATES.has(sandbox.state)) {
			return DONT_SYNC_AGAIN;
		}
		const machine = await this.machineService.findOneOrFail(sandbox.machineId);
		if (machine.state !== MachineState.READY) {
			await this.settleIfMachineSilent(sandbox, machine, stop);
			return DONT_SYNC_AGAIN;
		}
		if (!STOPPABLE_STATES.has(sandbox.state)) {
			return DONT_SYNC_AGAIN;
		}

		await this.updateSandboxState(
			sandbox,
			{ state: SandboxState.STOPPING },
			{ runtimeIntent: stoppedIntent(stop) }
		);
		return DONT_SYNC_AGAIN;
	}

	async settlePause(sandbox: Sandbox): Promise<SyncState> {
		if (!sandbox.machineId) {
			return DONT_SYNC_AGAIN;
		}
		if (sandbox.state === SandboxState.STARTED) {
			this.logger.warn(
				`Sandbox ${sandbox.id} is started without an issued pause; issuing it`
			);
			await this.updateSandboxState(
				sandbox,
				{ state: SandboxState.PAUSING },
				{ runtimeIntent: PAUSED_INTENT }
			);
			return DONT_SYNC_AGAIN;
		}
		if (sandbox.state !== SandboxState.PAUSING) {
			return DONT_SYNC_AGAIN;
		}
		const machine = await this.machineService.findOneOrFail(sandbox.machineId);
		if (machine.state !== MachineState.READY) {
			await this.settleIfMachineSilent(sandbox, machine);
		}
		return DONT_SYNC_AGAIN;
	}

	private async settleIfMachineSilent(
		sandbox: Sandbox,
		machine: Machine,
		stop: SandboxStopRequest = GRACEFUL_STOP
	): Promise<void> {
		if (!machineSilent(machine, MACHINE_UNAVAILABLE_GRACE_MILLISECONDS)) {
			return;
		}
		this.logger.warn(
			`Machine ${machine.id} is silent; settling sandbox ${sandbox.id} as stopped without it`
		);
		const needsStoppedIntent =
			STOPPABLE_STATES.has(sandbox.state) ||
			sandbox.state === SandboxState.PAUSING;
		await this.updateSandboxState(
			sandbox,
			{
				state: SandboxState.STOPPED,
				desiredState: SandboxDesiredState.STOPPED,
			},
			needsStoppedIntent ? { runtimeIntent: stoppedIntent(stop) } : {}
		);
	}

	private async expireStalledMigration(sandbox: Sandbox): Promise<SyncState> {
		if (
			millisecondsBetween(sandbox.stateChangedAt, new Date()) >
			CONVERGENCE_TIMEOUT_MINUTES.restoring * MILLISECONDS_PER_MINUTE
		) {
			this.logger.warn(
				`Migration of sandbox ${sandbox.id} to machine ${sandbox.machineId} stalled; detaching it`
			);
			await this.updateSandboxState(sandbox, {
				state: SandboxState.STOPPED,
				machineId: null,
				prevMachineId: null,
			});
		}
		return DONT_SYNC_AGAIN;
	}
}
