/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Address, isAddress } from 'viem';
import { LISTED_EVM_ADDRESS } from '../../constants/sanctions-list-formats.constants';
import type { ListedAddress } from '../../types/sanctions.types';

export function listedEvmAddress(
	currency: string,
	value: string
): ListedAddress | null {
	if (!isAddress(value, { strict: false })) return null;
	return { currency, address: value.toLowerCase() as Address };
}

export function listedEvmAddressesInText(text: string): ListedAddress[] {
	return [...text.matchAll(LISTED_EVM_ADDRESS.IN_TEXT_PATTERN)].flatMap(
		([, currency, value]) =>
			listedEvmAddress(
				currency ?? LISTED_EVM_ADDRESS.UNLABELLED_CURRENCY,
				value ?? ''
			) ?? []
	);
}
