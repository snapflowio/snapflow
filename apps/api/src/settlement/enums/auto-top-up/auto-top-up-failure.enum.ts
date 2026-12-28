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

export const AutoTopUpFailure = {
	ALLOWANCE_TOO_LOW: 'allowance_too_low',
	BALANCE_TOO_LOW: 'balance_too_low',
	NO_DEPOSIT_ROOM: 'no_deposit_room',
	PAYER_SANCTIONED: 'payer_sanctioned',
	RELAY_FEE_ABOVE_CAP: 'relay_fee_above_cap',
	REVERTED: 'reverted',
	TRANSACTION_FAILED: 'transaction_failed',
} as const;

export type AutoTopUpFailure =
	(typeof AutoTopUpFailure)[keyof typeof AutoTopUpFailure];

export const autoTopUpFailureSchema = contract(
	'AutoTopUpFailure',
	z.enum(AutoTopUpFailure)
);
