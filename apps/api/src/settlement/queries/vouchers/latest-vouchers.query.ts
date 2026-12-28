/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { PaymentVoucher } from '../../entities/vouchers/payment-voucher.entity';

export async function latestVouchers(
	manager: EntityManager,
	channels: readonly Pick<PaymentChannel, 'latestVoucherId'>[]
): Promise<Map<string, PaymentVoucher>> {
	const ids = channels.flatMap(({ latestVoucherId }) => latestVoucherId ?? []);
	if (ids.length === 0) return new Map();
	const vouchers = await manager.find(PaymentVoucher, { id: { $in: ids } });
	return new Map(
		vouchers.map((voucher) => [voucher.paymentChannelId, voucher])
	);
}
