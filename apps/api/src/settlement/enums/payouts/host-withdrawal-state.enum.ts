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

export const HostWithdrawalState = {
	READY: 'ready',
	IN_PROGRESS: 'in_progress',
	BELOW_MINIMUM: 'below_minimum',
	PAYOUT_WALLET_MISSING: 'payout_wallet_missing',
	PAYOUT_WALLET_PENDING: 'payout_wallet_pending',
	HELD: 'held',
} as const;

export type HostWithdrawalState =
	(typeof HostWithdrawalState)[keyof typeof HostWithdrawalState];

export const hostWithdrawalStateSchema = contract(
	'HostWithdrawalState',
	z.enum(HostWithdrawalState)
);
