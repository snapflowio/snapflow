/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine, Sandbox, Snapshot } from '@snapflow/api-client';
import {
	getAllSnapshotsQueryKey,
	getMachineByIdQueryKey,
	getSandboxPriceQueryKey,
	getSandboxQueryKey,
	getSnapshotQueryKey,
	listMachinesQueryKey,
	listSandboxesQueryKey,
	listVolumesQueryKey,
} from '@snapflow/api-client/svelte-query';
import type { QueryKey } from '@tanstack/svelte-query';
import { sandboxForksScopeKey } from '#lib/api/sandboxes/sandboxes.ts';
import { escrowQueryKeys } from '#lib/api/settlement/escrow.ts';

export const notificationQueryKeys = {
	sandbox: (sandbox: Sandbox): readonly QueryKey[] => [
		listSandboxesQueryKey(),
		getSandboxQueryKey({ path: { sandboxIdOrName: sandbox.id } }),
		sandboxForksScopeKey,
	],
	sandboxPrice: (sandbox: Sandbox): readonly QueryKey[] => [
		getSandboxPriceQueryKey({ path: { sandboxIdOrName: sandbox.id } }),
	],
	funding: (): readonly QueryKey[] => escrowQueryKeys(),
	snapshot: (snapshot: Snapshot): readonly QueryKey[] => [
		getAllSnapshotsQueryKey(),
		getSnapshotQueryKey({ path: { id: snapshot.id } }),
	],
	volume: (): readonly QueryKey[] => [listVolumesQueryKey()],
	machine: (machine: Machine): readonly QueryKey[] => [
		listMachinesQueryKey(),
		getMachineByIdQueryKey({ path: { id: machine.id } }),
	],
};
