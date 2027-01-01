/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostMachine, Machine } from '@snapflow/api-client';
import { renderComponent } from '@tanstack/svelte-table';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	MONEY_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { ResourceTableBreakpoint } from '#lib/components/resource/table/resource-table.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import { locationLabel } from '#lib/features/locations/lib/location-format.ts';
import MachineListingCell from '#lib/features/machines/components/cells/machine-listing-cell.svelte';
import MachineMoneyCell from '#lib/features/machines/components/cells/machine-money-cell.svelte';
import ServerIcon from '~icons/keyline-icons/server-two-tone';
import {
	MachineListingStatus,
	machineListingStatus,
} from '../listing/machine-listing-status.ts';
import { machineCpuAllocation } from '../machine-format.ts';

const HOURLY_UNIT = '/h';
const NEVER_LABEL = 'Never';
const LISTING_STATUS_RANK = Object.values(MachineListingStatus);
const MISSING_RANK = LISTING_STATUS_RANK.length;
const MISSING_AMOUNT = -1;
const COLUMN_PX = {
	capacity: 128,
	listing: 168,
} as const;
const NAME_COLUMN_GROW = 3;
const LOCATION_COLUMN_GROW = 2;

const column = resourceColumnHelper<Machine>();

export interface MachineHostData {
	host: (machineId: string) => HostMachine | undefined;
	earnedMicroUsd: (machineId: string) => string | undefined;
}

function rentalData(data: MachineHostData, machine: Machine) {
	return {
		card: data.host(machine.id)?.currentPriceCard ?? undefined,
		earned: data.earnedMicroUsd(machine.id),
	};
}

export const machineNameColumn = (
	sublabel?: (machine: Machine) => string | undefined
) =>
	column.accessor('name', {
		id: 'name',
		header: 'Machine',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				tile: { icon: ServerIcon },
				secondary: sublabel?.(row.original),
			}),
	});

export const machineStateColumn = () =>
	column.accessor('state', {
		id: 'state',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) =>
			renderComponent(ResourceStateBadge, {
				state: row.original.state,
				errorReason: row.original.readinessReason,
			}),
	});

export const machineLocationColumn = (visibleFrom?: ResourceTableBreakpoint) =>
	column.accessor((machine) => locationLabel(machine.location), {
		id: 'location',
		header: 'Location',
		meta: { grow: LOCATION_COLUMN_GROW, visibleFrom },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	});

export const machineCapacityColumn = (visibleFrom?: ResourceTableBreakpoint) =>
	column.accessor((machine) => machine.currentAllocatedCpu ?? 0, {
		id: 'capacity',
		header: 'Capacity',
		meta: { width: COLUMN_PX.capacity, visibleFrom },
		cell: ({ row }) =>
			resourceTextCell({ label: machineCpuAllocation(row.original).label }),
	});

export const machineCheckedColumn = (visibleFrom?: ResourceTableBreakpoint) =>
	column.accessor((machine) => machine.lastChecked ?? '', {
		id: 'checked',
		header: 'Last seen',
		meta: { ...TIME_COLUMN, visibleFrom },
		cell: ({ row }) => timestampCell(row.original.lastChecked, NEVER_LABEL),
	});

export const machineListingColumn = (
	data: MachineHostData,
	visibleFrom?: ResourceTableBreakpoint
) =>
	column.accessor(
		(machine) => {
			const host = data.host(machine.id);
			return host
				? LISTING_STATUS_RANK.indexOf(machineListingStatus(host))
				: MISSING_RANK;
		},
		{
			id: 'listing',
			header: 'Listing',
			meta: { width: COLUMN_PX.listing, visibleFrom },
			cell: ({ row }) =>
				renderComponent(MachineListingCell, {
					host: data.host(row.original.id),
				}),
		}
	);

export const machinePriceColumn = (
	data: MachineHostData,
	visibleFrom?: ResourceTableBreakpoint
) =>
	column.accessor(
		(machine) => {
			const { card } = rentalData(data, machine);
			return card ? Number(card.machineHourMicroUsd) : MISSING_AMOUNT;
		},
		{
			id: 'price',
			header: 'Price',
			meta: { ...MONEY_COLUMN, visibleFrom },
			cell: ({ row }) =>
				renderComponent(MachineMoneyCell, {
					microUsd: rentalData(data, row.original).card?.machineHourMicroUsd,
					unit: HOURLY_UNIT,
				}),
		}
	);

export const machineEarnedColumn = (
	data: MachineHostData,
	visibleFrom?: ResourceTableBreakpoint
) =>
	column.accessor(
		(machine) => Number(rentalData(data, machine).earned ?? MISSING_AMOUNT),
		{
			id: 'earned',
			header: 'Earned',
			meta: { ...MONEY_COLUMN, visibleFrom },
			cell: ({ row }) =>
				renderComponent(MachineMoneyCell, {
					microUsd: rentalData(data, row.original).earned,
				}),
		}
	);
