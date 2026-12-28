/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';
import type { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import type { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { microUsd } from '../escrow/escrow-amount.util';

export interface ChargeAmounts {
	priceMicroUsd: bigint;
	supplyCostMicroUsd: bigint;
}

export function meteredAmounts(
	charge: Pick<
		PaymentChannelCharge,
		| 'collectedMicroUsd'
		| 'writtenOffMicroUsd'
		| 'postedMicroUsd'
		| 'supplyReleasedMicroUsd'
	>,
	metered: ChargeAmounts
): ChargeAmounts {
	const priceMicroUsd = maxBigInt(
		metered.priceMicroUsd,
		microUsd(charge.collectedMicroUsd) + microUsd(charge.writtenOffMicroUsd)
	);
	return {
		priceMicroUsd,
		supplyCostMicroUsd: maxBigInt(
			minBigInt(
				metered.supplyCostMicroUsd - microUsd(charge.supplyReleasedMicroUsd),
				priceMicroUsd
			),
			microUsd(charge.postedMicroUsd),
			0n
		),
	};
}

export function boundCharge(
	charged: bigint,
	channel: Pick<PaymentChannel, 'signedMicroUsd' | 'unsignedWrittenOffMicroUsd'>
): bigint {
	return maxBigInt(
		charged,
		microUsd(channel.signedMicroUsd) +
			microUsd(channel.unsignedWrittenOffMicroUsd)
	);
}

export function billableMicroUsd(
	channel: Pick<
		PaymentChannel,
		'chargedMicroUsd' | 'unsignedWrittenOffMicroUsd'
	>
): bigint {
	return (
		microUsd(channel.chargedMicroUsd) -
		microUsd(channel.unsignedWrittenOffMicroUsd)
	);
}

export function closedMicroUsd(
	channel: Pick<PaymentChannel, 'claimedMicroUsd' | 'writtenOffMicroUsd'>
): bigint {
	return (
		microUsd(channel.claimedMicroUsd) + microUsd(channel.writtenOffMicroUsd)
	);
}
