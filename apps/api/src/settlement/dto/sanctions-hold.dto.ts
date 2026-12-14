/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import type { ActiveSanctionsHold } from '../queries/sanctions-hold.query';
import { bytes32Hex, evmAddress } from './fields/evm.field';

export const sanctionsHoldSchema = contract(
	'SanctionsHold',
	z.object({
		id: z.uuid(),
		organizationId: z.uuid(),
		organizationName: z.string(),
		customerAddress: evmAddress.meta({
			description: 'The team wallet the held deposit was credited to',
		}),
		payerAddress: evmAddress.meta({
			description: 'The third-party wallet that matched the OFAC SDN list',
		}),
		amountMicroUsd: decimalString.meta({
			description:
				'Deposited micro-USD held out of what the team can spend until an admin releases it',
		}),
		transactionHash: bytes32Hex.meta({
			description: 'Transaction of the held deposit',
		}),
		createdAt: z.iso.datetime().meta({
			description: 'When the deposit was indexed and held',
		}),
	})
);

export type SanctionsHoldDto = z.input<typeof sanctionsHoldSchema>;

export function toSanctionsHoldDto(
	hold: ActiveSanctionsHold
): SanctionsHoldDto {
	return {
		id: hold.id,
		organizationId: hold.organizationId,
		organizationName: hold.organizationName,
		customerAddress: hold.customerAddress,
		payerAddress: hold.payerAddress,
		amountMicroUsd: hold.amountMicroUsd,
		transactionHash: hold.transactionHash,
		createdAt: new Date(hold.createdAt).toISOString(),
	};
}
