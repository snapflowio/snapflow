/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SandboxTermination } from '@snapflow/schemas/sandbox/schemas/sandbox-termination.schema';
import { GRACEFUL_STOP } from '../constants/sandbox-stop.constants';
import type { SandboxStopRequest } from '../dto/stop-sandbox-query.dto';
import type { Sandbox } from '../entities/sandbox.entity';
import { sandboxTermination } from '../utils/state/sandbox-termination.util';
import { SandboxEvent } from './sandbox.event';

export class SandboxStoppedEvent extends SandboxEvent {
	readonly termination: SandboxTermination | undefined;

	constructor(
		sandbox: Sandbox,
		readonly stop: SandboxStopRequest = GRACEFUL_STOP
	) {
		super(sandbox);
		this.termination = sandboxTermination(sandbox);
	}
}
