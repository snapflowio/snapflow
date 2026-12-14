/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DashboardMode } from '#lib/features/dashboard/lib/dashboard-mode.ts';
import { getDashboardMode } from '#lib/features/dashboard/state/dashboard-mode.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

export class HomeOverview {
	readonly #permission = getOrganizationPermission();
	readonly #mode = getDashboardMode();

	readonly canReadBilling = $derived(
		this.#permission.can({ billing: ['read'] })
	);
	readonly canReadPayouts = $derived(
		this.#permission.can({ payouts: ['read'] })
	);
	readonly canReadMachines = $derived(
		this.#permission.can({ machines: ['read'] })
	);
	readonly hosting = $derived(this.#mode.current === DashboardMode.Host);
}
