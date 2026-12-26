/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowSignerGrant } from '@snapflow/api-client';
import { PERCENT_SCALE } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

const SIGNER_BUDGET_WARNING_PERCENT = 80n;

type SignerSpend = Pick<EscrowSignerGrant, 'spent' | 'spendCap'>;

export function signerSpentLabel(grant: SignerSpend): string {
	return `Spent ${formatUsd(grant.spent)} of ${formatUsd(grant.spendCap)}`;
}

export function signerBudgetLow(grant: SignerSpend): boolean {
	return (
		BigInt(grant.spent) * BigInt(PERCENT_SCALE) >=
		BigInt(grant.spendCap) * SIGNER_BUDGET_WARNING_PERCENT
	);
}
