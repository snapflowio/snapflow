/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isAddress, isAddressEqual } from 'viem';

const ADDRESS_PREFIX_LENGTH = 6;
const ADDRESS_SUFFIX_LENGTH = 4;

export function sameAddress(
	left: string | null | undefined,
	right: string | null | undefined
): boolean {
	return Boolean(
		left &&
			right &&
			isAddress(left) &&
			isAddress(right) &&
			isAddressEqual(left, right)
	);
}

export function shortAddress(address: string): string {
	return `${address.slice(0, ADDRESS_PREFIX_LENGTH)}…${address.slice(-ADDRESS_SUFFIX_LENGTH)}`;
}
