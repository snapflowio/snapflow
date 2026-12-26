/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createProtectedAccessGrant,
	deleteSandboxExposure,
	type Exposure,
	ExposureObservedState,
	ensurePreviewExposure,
	listSandboxExposures,
	requestSystemExposure,
	type Sandbox,
	type SystemExposureService,
} from '@snapflow/api-client';
import { listSandboxExposuresQueryKey } from '@snapflow/api-client/svelte-query';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import { idempotencyHeaders } from '#lib/api/client/api-client.ts';
import {
	ACCESS_SESSION_DURATION_SECONDS,
	openWorkloadSession,
	type WorkloadAccess,
	workloadAccess,
} from '#lib/api/workloads/access.ts';

type SandboxAccessTarget = Pick<Sandbox, 'id'>;

const EXPOSURE_POLL_MILLISECONDS = 5_000;
const CHANGING_STATES: ReadonlySet<ExposureObservedState> = new Set([
	ExposureObservedState.Pending,
	ExposureObservedState.Deleting,
]);

export function sandboxExposuresQueryOptions(sandboxId: string) {
	const path = { sandboxId };
	return queryOptions({
		queryKey: listSandboxExposuresQueryKey({ path }),
		queryFn: async ({ signal }) =>
			(await listSandboxExposures({ path, signal })).data,
		refetchInterval: ({ state }) =>
			state.data?.some(({ observedState }) =>
				CHANGING_STATES.has(observedState)
			)
				? EXPOSURE_POLL_MILLISECONDS
				: false,
	});
}

export function ensureSandboxPortMutationOptions(sandboxId: string) {
	return mutationOptions({
		mutationFn: async (port: number) =>
			(await ensurePreviewExposure({ path: { sandboxId, port } })).data,
		meta: {
			invalidates: [sandboxExposuresQueryOptions(sandboxId).queryKey],
		},
	});
}

export function closeSandboxPortMutationOptions(sandboxId: string) {
	return mutationOptions({
		mutationFn: ({ id: exposureId }: Pick<Exposure, 'id'>) =>
			deleteSandboxExposure({ path: { sandboxId, exposureId } }),
		meta: {
			invalidates: [sandboxExposuresQueryOptions(sandboxId).queryKey],
		},
	});
}

export async function requestSandboxSystemAccess(
	sandbox: SandboxAccessTarget,
	service: SystemExposureService
): Promise<WorkloadAccess> {
	const exposure = await requestSystemExposure({
		path: { sandboxId: sandbox.id, service },
		body: { durationSeconds: ACCESS_SESSION_DURATION_SECONDS },
		headers: idempotencyHeaders(),
	});
	return grantSandboxExposureAccess(sandbox, exposure.data.id);
}

export async function grantSandboxExposureAccess(
	sandbox: SandboxAccessTarget,
	exposureId: string
): Promise<WorkloadAccess> {
	const { data, response } = await createProtectedAccessGrant({
		path: { sandboxId: sandbox.id, exposureId },
		body: { sessionLifetimeSeconds: ACCESS_SESSION_DURATION_SECONDS },
		headers: idempotencyHeaders(),
	});
	return workloadAccess(data, response);
}

export async function openSandboxSystemSession(
	sandbox: SandboxAccessTarget,
	service: SystemExposureService
): Promise<WorkloadAccess> {
	return openWorkloadSession(
		await requestSandboxSystemAccess(sandbox, service)
	);
}
