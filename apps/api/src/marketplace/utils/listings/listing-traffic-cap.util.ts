/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BYTES_PER_GIGABYTE } from '../../../billing/constants/billing.constants';

export function trafficCapReached(
	capGb: number | null,
	bytes: bigint
): boolean {
	return capGb !== null && bytes >= BigInt(capGb) * BigInt(BYTES_PER_GIGABYTE);
}
