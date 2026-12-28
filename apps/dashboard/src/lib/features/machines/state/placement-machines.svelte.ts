/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import {
	listingQueryOptions,
	placementListingsQueryOptions,
} from '#lib/api/listings.ts';

const SELECT_MACHINE = 'Select a machine';
const LOADING_MACHINES = 'Loading machines';
const MACHINES_FAILED = "Couldn't load the machines";
const NO_MACHINE_AVAILABLE = 'No machine has room right now';

export class PlacementMachines {
	readonly options;
	readonly placeholder;

	constructor(selectedMachineId: () => string) {
		const machines = createQuery(() => placementListingsQueryOptions());
		const missingSelection = $derived(
			Boolean(selectedMachineId()) &&
				machines.data !== undefined &&
				!machines.data.items.some(
					(machine) => machine.machineId === selectedMachineId()
				)
		);
		const selected = createQuery(() => ({
			...listingQueryOptions(selectedMachineId()),
			enabled: missingSelection,
		}));
		this.options = $derived.by(() => {
			const listed = machines.data?.items ?? [];
			const all =
				missingSelection && selected.data ? [selected.data, ...listed] : listed;
			return all.map((machine) => ({
				label: `${machine.name} · ${machine.hostName}`,
				value: machine.machineId,
			}));
		});
		this.placeholder = $derived.by(() => {
			if (this.options.length > 0) return SELECT_MACHINE;
			if (machines.isError) return MACHINES_FAILED;
			return machines.isPending ? LOADING_MACHINES : NO_MACHINE_AVAILABLE;
		});
	}
}
