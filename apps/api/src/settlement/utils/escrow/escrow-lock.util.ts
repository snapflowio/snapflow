/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	MARGIN_SPEND_LOCK_NAMESPACE,
	SETTLEMENT_ESCROW_LOCK_NAMESPACE,
} from '../../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import type { EscrowIdentity } from '../../types/escrow.types';

function contractKey({ chainId, contractAddress }: EscrowIdentity): string {
	return `${chainId}:${contractAddress}`;
}

export function lockEscrow(
	manager: EntityManager,
	escrow: EscrowIdentity
): Promise<void> {
	return lockAdvisoryKey(
		manager,
		contractKey(escrow),
		SETTLEMENT_ESCROW_LOCK_NAMESPACE
	);
}

export function lockMarginSpend(
	manager: EntityManager,
	payouts: EscrowIdentity
): Promise<void> {
	return lockAdvisoryKey(
		manager,
		contractKey(payouts),
		MARGIN_SPEND_LOCK_NAMESPACE
	);
}
