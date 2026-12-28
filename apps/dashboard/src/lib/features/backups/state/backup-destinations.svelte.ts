/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Destination } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { destinationsQueryOptions } from '#lib/api/destinations.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

const UNKNOWN_DESTINATION = 'Unknown destination';
const MISSING_REASON = 'Add a destination first';
const LOADING_REASON = 'Loading destinations';
const FAILED_REASON = 'Destinations could not be loaded';
const NO_READ_REASON = 'You need destination read access';

export class BackupDestinations {
	readonly #permission = getOrganizationPermission();
	readonly canRead = $derived(this.#permission.can({ destinations: ['read'] }));
	readonly canWrite = $derived(
		this.#permission.can({ destinations: ['write'] })
	);
	readonly query = createQuery(() => ({
		...destinationsQueryOptions(),
		enabled: this.canRead,
	}));
	readonly items: readonly Destination[] = $derived(this.query.data ?? []);
	readonly options: readonly ChipOption[] = $derived(
		this.items.map(({ id, name }) => ({ value: id, label: name }))
	);
	readonly missing = $derived(this.query.data?.length === 0);

	readonly blockedReason: string | undefined = $derived.by(() => {
		if (!this.canRead) return NO_READ_REASON;
		if (this.query.isLoadingError) return FAILED_REASON;
		if (this.query.data === undefined) return LOADING_REASON;
		return this.missing ? MISSING_REASON : undefined;
	});

	nameOf = (destinationId: string): string =>
		this.items.find(({ id }) => id === destinationId)?.name ??
		UNKNOWN_DESTINATION;
}
