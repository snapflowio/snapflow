/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MachineState, SandboxState } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import { escrowAccountQueryOptions } from '#lib/api/settlement/escrow.ts';
import { DashboardMode } from '#lib/features/dashboard/lib/dashboard-mode.ts';
import { getDashboardMode } from '#lib/features/dashboard/state/dashboard-mode.svelte.ts';
import { machineOnline } from '#lib/features/machines/lib/machine-attention.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { formatCount } from '#lib/utils/format.ts';

const RUNNING_SANDBOX_LIMIT = 100;
const MORE_SUFFIX = '+';

export class HomeOverview {
	readonly #permission = getOrganizationPermission();
	readonly #mode = getDashboardMode();

	readonly canReadBilling = $derived(
		this.#permission.can({ billing: ['read'] })
	);
	readonly hosting = $derived(
		this.#mode.current === DashboardMode.Host &&
			this.#permission.can({ machines: ['read'] })
	);

	readonly account = createQuery(() => ({
		...escrowAccountQueryOptions(),
		enabled: this.canReadBilling,
	}));
	readonly #running = createQuery(() =>
		sandboxListQueryOptions({
			states: [SandboxState.Started],
			limit: RUNNING_SANDBOX_LIMIT,
		})
	);
	readonly #machines = createQuery(() => ({
		...allMachinesQueryOptions(),
		enabled: this.hosting,
	}));

	readonly runningLabel: string | undefined = $derived.by(() => {
		const page = this.#running.data;
		if (!page) return undefined;
		const count = formatCount(page.items.length);
		return page.nextCursor ? `${count}${MORE_SUFFIX}` : count;
	});

	readonly machinesLabel: string | undefined = $derived.by(() => {
		const machines = this.#machines.data;
		if (!machines) return undefined;
		const fleet = machines.filter(
			(machine) => machine.state !== MachineState.Decommissioned
		);
		const online = fleet.filter(machineOnline).length;
		return `${formatCount(online)} of ${formatCount(fleet.length)}`;
	});
}
