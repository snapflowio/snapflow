/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type HostMachineListing,
	ListingState,
	ListingVisibility,
} from '@snapflow/api-client';
import { DECIMAL_STRING_PATTERN } from '@snapflow/schemas/common/constants/string-patterns.constants';
import type { ChipSwitchOption } from '#lib/components/ui/chip/chip-switch.svelte';
import { monthKey } from '#lib/features/billing/lib/billing-usage-period.ts';
import { DECIMAL_BASE } from '#lib/utils/usd.ts';

const BYTES_PER_GIGABYTE = 1_000_000_000n;
const TRAFFIC_FRACTION_DIGITS = 2;
const TRAFFIC_FRACTION_SCALE = DECIMAL_BASE ** BigInt(TRAFFIC_FRACTION_DIGITS);
const NO_TRAFFIC_BYTES = '0';

export function trafficThisMonth(
	listing: Pick<HostMachineListing, 'trafficBytes' | 'trafficMonth'>,
	now: Date
): string {
	return listing.trafficMonth === monthKey(now) && listing.trafficBytes
		? listing.trafficBytes
		: NO_TRAFFIC_BYTES;
}

export function formatTrafficBytes(bytes: string): string {
	const scaled = (BigInt(bytes) * TRAFFIC_FRACTION_SCALE) / BYTES_PER_GIGABYTE;
	const whole = scaled / TRAFFIC_FRACTION_SCALE;
	const fraction = (scaled % TRAFFIC_FRACTION_SCALE)
		.toString()
		.padStart(TRAFFIC_FRACTION_DIGITS, '0');
	return `${whole}.${fraction} GB`;
}

export const TRAFFIC_CAP_ERROR =
	'Enter a whole number of GB, or leave it empty for no cap.';

export function trafficCapInput(capGb: number | null): string {
	return capGb === null ? '' : String(capGb);
}

export function parseTrafficCap(input: string): number | null | undefined {
	const trimmed = input.trim();
	if (trimmed === '') return null;
	if (!DECIMAL_STRING_PATTERN.test(trimmed)) return undefined;
	const capGb = Number(trimmed);
	return capGb > 0 && Number.isSafeInteger(capGb) ? capGb : undefined;
}

export type ListedState =
	| typeof ListingState.Listed
	| typeof ListingState.Paused;

export const LISTING_STATE_SWITCH: readonly ChipSwitchOption<ListedState>[] = [
	{ value: ListingState.Listed, label: 'Listed' },
	{ value: ListingState.Paused, label: 'Paused' },
];

export const LISTING_VISIBILITY_SWITCH: readonly ChipSwitchOption<ListingVisibility>[] =
	[
		{ value: ListingVisibility.Public, label: 'Public' },
		{ value: ListingVisibility.Private, label: 'Private' },
	];

export function listedState(state: ListingState): ListedState {
	return state === ListingState.Listed
		? ListingState.Listed
		: ListingState.Paused;
}
