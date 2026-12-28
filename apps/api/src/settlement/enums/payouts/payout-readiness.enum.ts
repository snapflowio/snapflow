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

export const PayoutReadiness = {
	NOT_SET_UP: 'not_set_up',
	BLOCKED: 'blocked',
	TAX_FORM_REQUIRED: 'tax_form_required',
	READY: 'ready',
} as const;

export const payoutReadinessSchema = contract(
	'PayoutReadiness',
	z.enum(PayoutReadiness)
);

export type PayoutReadiness =
	(typeof PayoutReadiness)[keyof typeof PayoutReadiness];

export const PAYOUT_WALLET_USABLE: ReadonlySet<PayoutReadiness> = new Set([
	PayoutReadiness.TAX_FORM_REQUIRED,
	PayoutReadiness.READY,
]);
