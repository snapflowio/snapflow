/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type HostMachine, ListingVisibility } from '@snapflow/api-client';
import type { EarningsStatus } from '#lib/features/earnings/lib/earnings-status.ts';

export const MachineListingStatus = {
	Listed: 'listed',
	Paused: 'paused',
	Private: 'private',
	UnderReview: 'under-review',
} as const;

export type MachineListingStatus =
	(typeof MachineListingStatus)[keyof typeof MachineListingStatus];

export const MACHINE_LISTING_STATUS = {
	[MachineListingStatus.Listed]: {
		label: 'Listed',
		shape: 'check',
		tone: 'success',
		description: 'Renters can place sandboxes on this machine.',
	},
	[MachineListingStatus.Paused]: {
		label: 'Paused',
		shape: 'paused',
		tone: 'neutral',
		description:
			'Listed publicly, but the machine is paused or withdrawn. Running sandboxes keep running; renters see it again once it resumes.',
	},
	[MachineListingStatus.Private]: {
		label: 'Private',
		shape: 'dashed',
		tone: 'neutral',
		description: 'Runs only this organization’s sandboxes, unbilled.',
	},
	[MachineListingStatus.UnderReview]: {
		label: 'Under review',
		shape: 'alert',
		tone: 'warning',
		description: null,
	},
} as const satisfies Record<MachineListingStatus, EarningsStatus>;

export function machineListingStatus(host: HostMachine): MachineListingStatus {
	if (host.restrictedAt) return MachineListingStatus.UnderReview;
	if (host.listing.visibility === ListingVisibility.Private) {
		return MachineListingStatus.Private;
	}
	return host.offered
		? MachineListingStatus.Listed
		: MachineListingStatus.Paused;
}

export function machineListingStatusCopy(host: HostMachine): EarningsStatus {
	const status = MACHINE_LISTING_STATUS[machineListingStatus(host)];
	return status.description === null && host.restrictionReason
		? { ...status, description: host.restrictionReason }
		: status;
}

export function listsPublicly(host: HostMachine): boolean {
	return host.listing.visibility === ListingVisibility.Public;
}
