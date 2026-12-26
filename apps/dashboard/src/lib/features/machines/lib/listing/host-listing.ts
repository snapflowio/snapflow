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
	ListingVisibility,
} from '@snapflow/api-client';
import { MONTHLY_TRAFFIC_CAP_GB } from '@snapflow/schemas/marketplace/constants/listing.constants';
import { formatUnits } from 'viem';
import type { ChipSwitchOption } from '#lib/components/ui/chip/chip-switch.svelte';
import { monthKey } from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import { DISPLAY_LOCALE, parseWholeNumber } from '#lib/utils/format.ts';

const GIGABYTE_DECIMALS = 9;
const TRAFFIC_FRACTION_DIGITS = 2;
const TRAFFIC_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	minimumFractionDigits: TRAFFIC_FRACTION_DIGITS,
	maximumFractionDigits: TRAFFIC_FRACTION_DIGITS,
	roundingMode: 'trunc',
	useGrouping: false,
});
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
	return `${TRAFFIC_FORMAT.format(formatUnits(BigInt(bytes), GIGABYTE_DECIMALS) as Intl.StringNumericLiteral)} GB`;
}

export const TRAFFIC_CAP_ERROR = `Enter a whole number of GB up to ${MONTHLY_TRAFFIC_CAP_GB.MAXIMUM.toLocaleString(DISPLAY_LOCALE)}, or leave it empty for no cap.`;

export function trafficCapInput(capGb: number | null): string {
	return capGb === null ? '' : String(capGb);
}

export function parseTrafficCap(input: string): number | null | undefined {
	const trimmed = input.trim();
	if (trimmed === '') return null;
	return (
		parseWholeNumber(
			trimmed,
			MONTHLY_TRAFFIC_CAP_GB.MINIMUM,
			MONTHLY_TRAFFIC_CAP_GB.MAXIMUM
		) ?? undefined
	);
}

export const LISTING_SWITCH: readonly ChipSwitchOption<ListingVisibility>[] = [
	{ value: ListingVisibility.Public, label: 'Listed' },
	{ value: ListingVisibility.Private, label: 'Not listed' },
];
