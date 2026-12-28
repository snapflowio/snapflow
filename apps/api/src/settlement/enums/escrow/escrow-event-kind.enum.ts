/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { SETTLEMENT_CONTRACTS_ABI } from '../../constants/escrow.constants';
import type { EscrowEventKind } from '../../types/escrow.types';

export const SETTLEMENT_EVENT_KINDS: readonly EscrowEventKind[] = [
	...new Set(
		SETTLEMENT_CONTRACTS_ABI.flatMap((item) =>
			item.type === 'event' ? [item.name] : []
		)
	),
].sort();

export const escrowEventKindSchema = contract(
	'EscrowEventKind',
	z.enum(SETTLEMENT_EVENT_KINDS)
);
