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

export const VoucherLimit = {
	CUSTOMER_BALANCE: 'customer_balance',
	SIGNER_CAP: 'signer_cap',
	SIGNER_BUDGET: 'signer_budget',
	SIGNER_MISSING: 'signer_missing',
	SIGNER_THAWING: 'signer_thawing',
	SIGNER_REVOKED: 'signer_revoked',
	SIGNER_EXPIRED: 'signer_expired',
	MONTHLY_BUDGET: 'monthly_budget',
	ACCOUNT_SUSPENDED: 'account_suspended',
	DEPOSITS_DENIED: 'deposits_denied',
	SANCTIONS_CASE: 'sanctions_case',
} as const;

export type VoucherLimit = (typeof VoucherLimit)[keyof typeof VoucherLimit];

export const voucherLimitSchema = contract(
	'VoucherLimit',
	z.enum(VoucherLimit)
);

export const admissionVoucherLimitSchema = voucherLimitSchema.exclude([
	'CUSTOMER_BALANCE',
	'MONTHLY_BUDGET',
]);

export type AdmissionVoucherLimit = z.output<
	typeof admissionVoucherLimitSchema
>;
