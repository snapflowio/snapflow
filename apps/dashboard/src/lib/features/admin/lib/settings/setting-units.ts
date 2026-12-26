/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	formatBasisPointsPercent,
	parseWholeNumber,
} from '#lib/utils/format.ts';
import { centsToMicroUsd, formatMicroUsd, formatUsd } from '#lib/utils/usd.ts';

export interface SettingUnit {
	readonly label: string;
	readonly format?: (value: number) => string;
}

function usdcFromCents(cents: number): string {
	return `${formatUsd(centsToMicroUsd(cents))} USDC`;
}

export const SETTING_UNITS = {
	gib: { label: 'GiB' },
	vcpus: { label: 'vCPUs' },
	mbps: { label: 'Mbps' },
	iops: { label: 'IOPS' },
	mibPerSecond: { label: 'MiB/s' },
	usdcCents: { label: 'cents', format: usdcFromCents },
	basisPoints: { label: 'basis points', format: formatBasisPointsPercent },
	microUsdcPerGibMonth: {
		label: 'µUSDC/GiB-month',
		format: (microUsd) =>
			`${formatMicroUsd(String(microUsd))} USDC per GiB-month`,
	},
} as const satisfies Record<string, SettingUnit>;

export function settingUnitPreview(
	unit: SettingUnit,
	value: string
): string | undefined {
	const parsed = parseWholeNumber(value);
	return parsed === null ? undefined : unit.format?.(parsed);
}
