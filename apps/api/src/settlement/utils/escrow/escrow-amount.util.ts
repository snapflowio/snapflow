/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';

export function chainSeconds(date: Date): bigint {
	return BigInt(Math.floor(date.getTime() / MILLISECONDS_PER_SECOND));
}

export function secondsUntil(
	deadline: Date | null,
	nowSeconds: bigint
): number | null {
	if (deadline === null) return null;
	return Number(maxBigInt(0n, chainSeconds(deadline) - nowSeconds));
}

export function microUsd(value: string): bigint {
	return MicroUsd.parse(value).toBigInt();
}
