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

export const CustomerRefundStatus = {
	AWAITING_TREASURY: 'awaiting_treasury',
	PAID: 'paid',
	BLOCKED: 'blocked',
	CANCELLED: 'cancelled',
} as const;

export type CustomerRefundStatus =
	(typeof CustomerRefundStatus)[keyof typeof CustomerRefundStatus];

export const customerRefundStatusSchema = contract(
	'CustomerRefundStatus',
	z.enum(CustomerRefundStatus)
);
