/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Sandbox, SystemExposureService } from '@snapflow/api-client';
import { openSandboxSystemSession } from '#lib/api/sandboxes/exposure.ts';
import type { WorkloadSystemSessionArgs } from '#lib/features/workloads/state/workload-system-session.svelte.ts';
import type { WorkloadToolboxArgs } from '#lib/features/workloads/state/workload-toolbox.svelte.ts';

export function sandboxSystemSessionArgs(
	enabled: boolean,
	sandbox: Sandbox,
	service: SystemExposureService
): WorkloadSystemSessionArgs {
	return {
		enabled,
		scope: [sandbox.id, sandbox.machineId ?? null, service],
		open: () => openSandboxSystemSession(sandbox, service),
	};
}

export function sandboxToolboxArgs(
	enabled: boolean,
	sandbox: Sandbox
): WorkloadToolboxArgs {
	return {
		...sandboxSystemSessionArgs(
			enabled,
			sandbox,
			SystemExposureService.Toolbox
		),
		workloadId: sandbox.id,
	};
}
