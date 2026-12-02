/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { VoucherLimit } from '../../settlement/enums/voucher-limit.enum';

export const PAUSED_FOR_PAYMENT_PROPERTY = {
	type: Boolean,
	description:
		'Whether Snapflow paused the sandbox because its vouchers stopped covering its usage; it resumes once they cover it again',
} as const;

export const PAUSE_REASON_PROPERTY = {
	enum: VoucherLimit,
	enumName: 'VoucherLimit',
	nullable: true,
	description:
		'Why the vouchers of a sandbox paused for payment stopped covering it: automatic payments off, revoked, stopping, expired, out of scope, their hourly or total limit, the escrow balance, the monthly spend limit, or a host payment key that was replaced; null while the sandbox is not paused for payment or once vouchers flow again',
} as const;
