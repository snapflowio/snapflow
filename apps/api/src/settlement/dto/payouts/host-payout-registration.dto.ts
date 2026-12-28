/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	decimalString,
	hexString,
} from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import { MACHINE_HOST_SIGNATURE_PATTERN } from '../../../machine/constants/machine-registration.constants';
import type { HostPayoutRegistration } from '../../entities/payouts/host-payout-registration.entity';
import { hostPayoutRegistrationStatusSchema } from '../../enums/payouts/host-payout-registration-status.enum';
import { evmAddress } from '../fields/evm.field';

export const registerPayoutAddressSchema = contract(
	'RegisterPayoutAddress',
	z.strictObject({
		payoutAddress: evmAddress.meta({
			description:
				"The payout address the host key pins: the organization's payout wallet from the settlement document",
		}),
		nonce: decimalString.meta({
			description: "The host key's payoutNonceOf from the settlement document",
		}),
		deadline: decimalString.meta({
			description: 'Signature deadline in Unix seconds',
		}),
		signature: hexString(MACHINE_HOST_SIGNATURE_PATTERN).meta({
			description: "The host key's 65-byte EIP-712 PayoutAddress signature",
		}),
	})
);

export type RegisterPayoutAddressDto = z.output<
	typeof registerPayoutAddressSchema
>;

export const hostPayoutRegistrationSchema = contract(
	'HostPayoutRegistration',
	z.object({
		id: z.uuid(),
		hostAddress: evmAddress,
		payoutAddress: evmAddress,
		nonce: decimalString,
		deadline: z.iso.datetime(),
		status: hostPayoutRegistrationStatusSchema,
		error: z.string().nullable(),
		createdAt: z.iso.datetime(),
		settledAt: nullableTimestamp,
	})
);

export type HostPayoutRegistrationDto = z.input<
	typeof hostPayoutRegistrationSchema
>;

export function toHostPayoutRegistrationDto(
	registration: HostPayoutRegistration
): HostPayoutRegistrationDto {
	return {
		id: registration.id,
		hostAddress: registration.hostAddress,
		payoutAddress: registration.payoutAddress,
		nonce: registration.nonce,
		deadline: registration.deadline.toISOString(),
		status: registration.status,
		error: registration.error,
		createdAt: registration.createdAt.toISOString(),
		settledAt: toIsoStringOrNull(registration.settledAt),
	};
}
