/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AccountDeletionBlockers } from '@snapflow/api-client';
import { formatUsdcInput } from '#lib/utils/usd.ts';

export function exactUsd(microUsd: string): string {
	return `$${formatUsdcInput(BigInt(microUsd))}`;
}

export function forfeitableCredit(
	blockers: AccountDeletionBlockers
): string | null {
	return BigInt(blockers.forfeitableCreditMicroUsd) > 0n
		? exactUsd(blockers.forfeitableCreditMicroUsd)
		: null;
}
