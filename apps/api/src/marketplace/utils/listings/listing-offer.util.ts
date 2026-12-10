/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineListing } from '../../entities/machine-listing.entity';
import { ListingVisibility } from '../../enums/listing-visibility.enum';

const RETIRED_MACHINE_STATES: ReadonlySet<MachineState> = new Set([
	MachineState.DISABLED,
	MachineState.DECOMMISSIONED,
]);

export type OfferMachine = Pick<
	Machine,
	'unschedulable' | 'withdrawnAt' | 'state'
>;

export type OfferListing = Pick<MachineListing, 'visibility'>;

export function offeredToRenters(
	machine: OfferMachine,
	listing: OfferListing | null
): boolean {
	return (
		listing?.visibility === ListingVisibility.PUBLIC &&
		!machine.unschedulable &&
		machine.withdrawnAt === null &&
		!RETIRED_MACHINE_STATES.has(machine.state)
	);
}

export function nextListedSince(
	machine: OfferMachine & Pick<Machine, 'listedSince'>,
	listing: OfferListing | null,
	now: Date
): Date | null {
	return offeredToRenters(machine, listing)
		? (machine.listedSince ?? now)
		: null;
}

export async function syncListedSince(
	manager: EntityManager,
	machine: Machine
): Promise<void> {
	const listing = await manager.findOne(MachineListing, {
		machineId: machine.id,
	});
	machine.listedSince = nextListedSince(
		machine,
		listing,
		await databaseNow(manager)
	);
}
