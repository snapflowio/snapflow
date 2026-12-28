/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import { SANDBOX_ACCESS } from '#lib/features/organizations/lib/organization-permission.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

export class HomeOverview {
	readonly #permission = getOrganizationPermission();
	readonly #attention = getAttention();

	readonly canReadBilling = $derived(
		this.#permission.can({ billing: ['read'] })
	);
	readonly canReadPayouts = $derived(
		this.#permission.can({ payouts: ['read'] })
	);
	readonly canReadMachines = $derived(
		this.#permission.can({ machines: ['read'] })
	);
	readonly canReadServices = $derived(
		this.#permission.can({ projects: ['read'], services: ['read'] })
	);
	readonly canReadDeployments = $derived(
		this.#permission.can({ deployments: ['read'] })
	);
	readonly canReadSandboxes = $derived(this.#permission.can(SANDBOX_ACCESS));
	readonly hosting = $derived(this.#attention.hosting);
}
