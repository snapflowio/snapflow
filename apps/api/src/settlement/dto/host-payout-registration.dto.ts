/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsEthereumAddress, Matches } from 'class-validator';
import type { Address, Hex } from 'viem';
import { MACHINE_HOST_SIGNATURE_PATTERN } from '../../machine/constants/machine-registration.constants';
import {
	EVM_ADDRESS_API_PROPERTY,
	UINT_STRING_API_PROPERTY,
} from '../constants/settlement.constants';
import type { HostPayoutRegistration } from '../entities/host-payout-registration.entity';
import { HostPayoutRegistrationStatus } from '../enums/host-payout-registration-status.enum';

const UINT_PATTERN = new RegExp(UINT_STRING_API_PROPERTY.pattern);

@ApiSchema({ name: 'RegisterPayoutAddress' })
export class RegisterPayoutAddressDto {
	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description:
			"The payout address the host key pins: the organization's payout wallet from the settlement document",
	})
	@IsEthereumAddress()
	payoutAddress: Address;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description: "The host key's payoutNonceOf from the settlement document",
	})
	@Matches(UINT_PATTERN)
	nonce: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description: 'Signature deadline in Unix seconds',
	})
	@Matches(UINT_PATTERN)
	deadline: string;

	@ApiProperty({
		type: String,
		description: "The host key's 65-byte EIP-712 PayoutAddress signature",
		pattern: MACHINE_HOST_SIGNATURE_PATTERN.source,
	})
	@Matches(MACHINE_HOST_SIGNATURE_PATTERN)
	signature: Hex;
}

@ApiSchema({ name: 'HostPayoutRegistration' })
export class HostPayoutRegistrationDto {
	@ApiProperty({ format: 'uuid' })
	id: string;

	@ApiProperty(EVM_ADDRESS_API_PROPERTY)
	hostAddress: Address;

	@ApiProperty(EVM_ADDRESS_API_PROPERTY)
	payoutAddress: Address;

	@ApiProperty(UINT_STRING_API_PROPERTY)
	nonce: string;

	@ApiProperty({ type: String, format: 'date-time' })
	deadline: Date;

	@ApiProperty({
		enum: HostPayoutRegistrationStatus,
		enumName: 'HostPayoutRegistrationStatus',
	})
	status: HostPayoutRegistrationStatus;

	@ApiProperty({ type: String, nullable: true })
	error: string | null;

	@ApiProperty({ type: String, format: 'date-time' })
	createdAt: Date;

	@ApiProperty({ type: String, format: 'date-time', nullable: true })
	settledAt: Date | null;

	static from(registration: HostPayoutRegistration): HostPayoutRegistrationDto {
		return {
			id: registration.id,
			hostAddress: registration.hostAddress,
			payoutAddress: registration.payoutAddress,
			nonce: registration.nonce,
			deadline: registration.deadline,
			status: registration.status,
			error: registration.error,
			createdAt: registration.createdAt,
			settledAt: registration.settledAt,
		};
	}
}
