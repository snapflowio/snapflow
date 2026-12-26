/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ChargeKind,
	type PaymentChannel,
	type PaymentChannelCharge,
} from '@snapflow/api-client';
import { PAYMENT_HOLD_COPY } from './billing-overview.ts';

const CHARGES_CURRENT_LABEL = 'Up to date';

export const CHARGE_KIND_LABELS = {
	[ChargeKind.Compute]: 'Compute',
	[ChargeKind.Volume]: 'Volume',
	[ChargeKind.Storage]: 'Stored data',
	[ChargeKind.PlatformService]: 'Snapflow service',
} as const satisfies Record<ChargeKind, string>;

export function pendingChargesMicroUsd(channel: PaymentChannel): string {
	const pending =
		BigInt(channel.chargedMicroUsd) -
		BigInt(channel.claimedMicroUsd) -
		BigInt(channel.writtenOffMicroUsd);
	return (pending > 0n ? pending : 0n).toString();
}

export function chargesStatus(channel: PaymentChannel): string {
	return channel.voucherError
		? PAYMENT_HOLD_COPY[channel.voucherError].title
		: CHARGES_CURRENT_LABEL;
}

export function chargeLabel(charge: PaymentChannelCharge): string {
	const resource = charge.volumeId ?? charge.sandboxId;
	const kind = CHARGE_KIND_LABELS[charge.kind];
	return resource ? `${kind} · ${resource}` : kind;
}

export function chargeKey(charge: PaymentChannelCharge): string {
	return [
		charge.kind,
		charge.placementPriceId,
		charge.volumeId,
		charge.startedAt,
	]
		.filter(Boolean)
		.join(':');
}
