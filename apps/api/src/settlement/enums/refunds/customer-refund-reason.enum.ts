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

export const CustomerRefundReason = {
	FAILED_SUPPLY: 'failed_supply',
	METERING_ERROR: 'metering_error',
	GOODWILL: 'goodwill',
	FRAUD_VICTIM: 'fraud_victim',
	CONSUMER_WITHDRAWAL: 'consumer_withdrawal',
} as const;

export type CustomerRefundReason =
	(typeof CustomerRefundReason)[keyof typeof CustomerRefundReason];

export const FORFEITABLE_CREDIT_REASONS: readonly CustomerRefundReason[] = [
	CustomerRefundReason.GOODWILL,
];

export const customerRefundReasonSchema = contract(
	'CustomerRefundReason',
	z.enum(CustomerRefundReason)
);
