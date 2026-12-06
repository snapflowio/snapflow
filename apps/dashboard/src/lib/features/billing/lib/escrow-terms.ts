/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { isAddress, isAddressEqual, zeroAddress } from 'viem';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';

const ANY_HOST_LABEL = 'Any host';

export function signerHostLabel(host: string | null): string {
	if (host === null) return ANY_HOST_LABEL;
	return isAddress(host) && isAddressEqual(host, zeroAddress)
		? ANY_HOST_LABEL
		: shortAddress(host);
}

export function unixSecondsDate(seconds: string | bigint): Date {
	return new Date(Number(BigInt(seconds)) * MILLISECONDS_PER_SECOND);
}

export function dateUnixSeconds(value: string | number): bigint {
	return BigInt(
		Math.floor(new Date(value).getTime() / MILLISECONDS_PER_SECOND)
	);
}
