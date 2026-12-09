/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowDomain } from '@snapflow/contracts/escrow';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { evmAddress } from './fields/evm.field';

export const escrowDomainSchema = contract(
	'EscrowDomain',
	z.object({
		name: z.string(),
		version: z.string(),
		chainId: z.int().meta({ description: 'EIP-155 chain id' }),
		verifyingContract: evmAddress,
	})
);

export type EscrowDomainDto = z.input<typeof escrowDomainSchema>;

export function toEscrowDomainDto(domain: EscrowDomain): EscrowDomainDto {
	return { ...domain };
}
