/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine } from '@snapflow/api-client';
import {
	getAllSnapshotsQueryKey,
	getMachineByIdQueryKey,
	getSandboxPriceQueryKey,
	getSandboxQueryKey,
	getSnapshotQueryKey,
	listMachinesQueryKey,
} from '@snapflow/api-client/svelte-query';
import type { QueryKey } from '@tanstack/svelte-query';
import {
	deploymentLogsQueryKey,
	deploymentRealtimeQueryKeys,
} from '#lib/api/deployments.ts';
import {
	ENVIRONMENT_LISTS_QUERY_KEY,
	environmentQueryKey,
} from '#lib/api/environments.ts';
import {
	sandboxBuildLogsQueryKey,
	sandboxLogsQueryKey,
	snapshotBuildLogsQueryKey,
} from '#lib/api/logs.ts';
import { PROJECT_LIST_KEYS, projectQueryKey } from '#lib/api/projects.ts';
import { sandboxForksScopeKey } from '#lib/api/sandboxes/sandbox-forks.ts';
import { SANDBOX_LIST_KEYS } from '#lib/api/sandboxes/sandboxes.ts';
import { serviceLogsQueryKey } from '#lib/api/services/runtime.ts';
import { serviceRealtimeQueryKeys } from '#lib/api/services/services.ts';
import { escrowQueryKeys } from '#lib/api/settlement/escrow.ts';
import { VOLUME_QUERY_KEYS } from '#lib/api/volumes.ts';

export const notificationQueryKeys = {
	sandbox: (sandboxId: string): readonly QueryKey[] => [
		...SANDBOX_LIST_KEYS,
		getSandboxQueryKey({ path: { sandboxIdOrName: sandboxId } }),
		sandboxForksScopeKey,
		sandboxBuildLogsQueryKey(sandboxId),
	],
	sandboxLogs: (sandboxId: string): readonly QueryKey[] => [
		sandboxLogsQueryKey(sandboxId),
	],
	sandboxPrice: (sandboxId: string): readonly QueryKey[] => [
		getSandboxPriceQueryKey({ path: { sandboxIdOrName: sandboxId } }),
	],
	funding: (): readonly QueryKey[] => escrowQueryKeys(),
	snapshot: (snapshotId: string): readonly QueryKey[] => [
		getAllSnapshotsQueryKey(),
		getSnapshotQueryKey({ path: { id: snapshotId } }),
		snapshotBuildLogsQueryKey(snapshotId),
	],
	volume: (): readonly QueryKey[] => VOLUME_QUERY_KEYS,
	machine: (machine: Machine): readonly QueryKey[] => [
		listMachinesQueryKey(),
		getMachineByIdQueryKey({ path: { id: machine.id } }),
	],
	project: (projectId: string): readonly QueryKey[] => [
		...PROJECT_LIST_KEYS,
		projectQueryKey(projectId),
	],
	environment: (
		environmentId: string,
		projectId: string
	): readonly QueryKey[] => [
		...PROJECT_LIST_KEYS,
		ENVIRONMENT_LISTS_QUERY_KEY,
		projectQueryKey(projectId),
		environmentQueryKey(environmentId),
	],
	service: serviceRealtimeQueryKeys,
	serviceLogs: (serviceId: string): readonly QueryKey[] => [
		serviceLogsQueryKey(serviceId),
	],
	deployment: deploymentRealtimeQueryKeys,
	deploymentLogs: (deploymentId: string): readonly QueryKey[] => [
		deploymentLogsQueryKey(deploymentId),
	],
};
