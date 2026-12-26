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
import type { EscrowEventKind } from '../../types/escrow.types';

const PENDING_WITHDRAWAL_CHANGE_KINDS = [
	'WithdrawalRequested',
	'WithdrawalCancelled',
	'Withdrawn',
] as const satisfies readonly EscrowEventKind[];

export type PendingWithdrawalChangeKind =
	(typeof PENDING_WITHDRAWAL_CHANGE_KINDS)[number];

export const pendingWithdrawalChangeKindSchema = contract(
	'PendingWithdrawalChangeKind',
	z.enum(PENDING_WITHDRAWAL_CHANGE_KINDS)
);
