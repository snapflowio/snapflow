/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { PLACEMENT_WAITING_STATES } from '../../sandbox/constants/sandbox-state-machine.constants';
import { GRACEFUL_STOP } from '../../sandbox/constants/sandbox-stop.constants';
import { startSandboxSchema } from '../../sandbox/dto/sandbox-placement.dto';
import type { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { StateChangeInProgressException } from '../../sandbox/exceptions/state-change-in-progress.exception';
import { SandboxLifecycleService } from '../../sandbox/services/lifecycle/sandbox-lifecycle.service';

const RUNNING_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.STARTED,
	SandboxState.PAUSED,
]);

export function isRunningSandbox(sandbox: Sandbox): boolean {
	return RUNNING_STATES.has(sandbox.state) || sandbox.awaitsAutomaticRestart();
}

export function isStoppedAtRest(sandbox: Sandbox): boolean {
	return (
		sandbox.state === SandboxState.STOPPED &&
		sandbox.desiredState === SandboxDesiredState.STOPPED &&
		!sandbox.pending
	);
}

async function unlessChanging(action: () => Promise<unknown>): Promise<void> {
	try {
		await action();
	} catch (error) {
		if (!(error instanceof StateChangeInProgressException)) throw error;
	}
}

@Injectable()
export class TemplateSandboxControlService {
	constructor(private readonly lifecycle: SandboxLifecycleService) {}

	async stopGracefully(sandbox: Sandbox): Promise<void> {
		if (
			!isRunningSandbox(sandbox) ||
			sandbox.desiredState === SandboxDesiredState.STOPPED
		) {
			return;
		}
		await unlessChanging(() =>
			this.lifecycle.stop(sandbox.id, sandbox.organizationId, GRACEFUL_STOP)
		);
	}

	async start(sandbox: Pick<Sandbox, 'id' | 'organizationId'>): Promise<void> {
		await this.lifecycle.start(
			sandbox.id,
			sandbox.organizationId,
			startSandboxSchema.parse({})
		);
	}

	async retire(sandbox: Sandbox): Promise<void> {
		if (sandbox.desiredState === SandboxDesiredState.DESTROYED) return;
		if (isRunningSandbox(sandbox)) {
			await this.stopGracefully(sandbox);
			return;
		}
		if (sandbox.pending && !PLACEMENT_WAITING_STATES.includes(sandbox.state)) {
			return;
		}
		await unlessChanging(() =>
			this.lifecycle.destroy(sandbox.id, sandbox.organizationId)
		);
	}
}
