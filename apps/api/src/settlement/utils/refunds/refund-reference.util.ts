/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { concatHex, type Hex } from 'viem';

const HEX_PREFIX = '0x';
const UUID_SEPARATOR = '-';

function referenceDigits(refundId: string): string {
	return refundId.replaceAll(UUID_SEPARATOR, '').toLowerCase();
}

export function withRefundReference(callData: Hex, refundId: string): Hex {
	return concatHex([callData, `${HEX_PREFIX}${referenceDigits(refundId)}`]);
}

export function carriesRefundReference(
	transactionInput: Hex,
	refundId: string
): boolean {
	return transactionInput.toLowerCase().includes(referenceDigits(refundId));
}
