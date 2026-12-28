/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	type PaymentChannelDto,
	toPaymentChannelDto,
} from '../../dto/channels/payment-channel.dto';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { SettlementParty } from '../../enums/settlement-party.enum';
import { PaymentChannelNotFoundException } from '../../exceptions/payment-channel-not-found.exception';
import { latestVouchers } from '../../queries/vouchers/latest-vouchers.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';

@Injectable()
export class PaymentChannelReadService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	async get(
		organizationId: string,
		parties: readonly SettlementParty[]
	): Promise<PaymentChannelDto> {
		if (!parties.includes(SettlementParty.CUSTOMER)) {
			throw new PaymentChannelNotFoundException();
		}
		const manager = this.entityManager.fork();
		const channel = await manager.findOne(PaymentChannel, {
			...configuredEscrow(this.config),
			customerOrganizationId: organizationId,
		});
		if (!channel) throw new PaymentChannelNotFoundException();
		const [described] = await this.describe(manager, [channel]);
		if (!described) throw new PaymentChannelNotFoundException();
		return described;
	}

	private async describe(
		manager: EntityManager,
		channels: readonly PaymentChannel[]
	): Promise<PaymentChannelDto[]> {
		const ids = channels.map(({ id }) => id);
		const latest = await latestVouchers(manager, channels);
		const charges =
			ids.length === 0
				? []
				: await manager.find(
						PaymentChannelCharge,
						{ paymentChannelId: { $in: ids }, settledAt: null },
						{ orderBy: { startedAt: QueryOrder.ASC, id: QueryOrder.ASC } }
					);
		return channels.map((channel) =>
			toPaymentChannelDto(
				channel,
				charges.filter(
					({ paymentChannelId }) => paymentChannelId === channel.id
				),
				latest.get(channel.id)
			)
		);
	}
}
