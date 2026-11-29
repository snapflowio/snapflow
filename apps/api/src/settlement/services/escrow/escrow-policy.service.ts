/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable } from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts';
import { type Address, type PublicClient, zeroAddress } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';

@Injectable()
export class EscrowPolicyService {
	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService
	) {}

	depositRoom(customer: Address | undefined): Promise<bigint> {
		return this.client.readContract({
			address: this.config.get('settlement.escrowAddress'),
			abi: snapflowEscrowAbi,
			functionName: 'maxDepositOf',
			args: [customer ?? zeroAddress],
		});
	}
}
