/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable } from '@nestjs/common';
import {
	type HostEarnings,
	MAX_RELAY_FEE,
	type PayoutPin,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import type { Address, Hex, PublicClient } from 'viem';
import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	HOST_SETTLEMENT_FAILURE,
	HOST_SETTLEMENT_GAS,
} from '../../constants/host-settlement.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type { EscrowClaimItem } from '../../types/escrow.types';
import {
	callRevertReason,
	contractRevertReason,
	isDefinitiveRevert,
} from '../../utils/chain-error.util';
import { hostShareBetween } from '../../utils/payouts/payout-due.util';
import { claimBatchGasFloor } from '../../utils/settlements/claim-batch-gas.util';
import { EscrowTermsService } from '../chain/escrow-terms.service';
import { RelayFeeQuoteService } from '../relay/relay-fee-quote.service';

export interface ClaimRoom {
	globalRoom: bigint;
	hostRoom: bigint;
	customerRoom: bigint;
	room: bigint;
}

export interface ClaimPair {
	customer: Address;
	host: Address;
}

function claimRoomOf([globalRoom, hostRoom, customerRoom]: readonly [
	bigint,
	bigint,
	bigint,
]): ClaimRoom {
	return {
		globalRoom,
		hostRoom,
		customerRoom,
		room: minBigInt(globalRoom, minBigInt(hostRoom, customerRoom)),
	};
}

export type SettlementSimulation =
	| { gas: bigint; requiredFee: bigint; failure: null }
	| { gas: null; requiredFee: null; failure: string };

export type ClaimBatchSimulation =
	| { paid: bigint; hostShare: bigint; failure: null }
	| { paid: null; hostShare: null; failure: string };

@Injectable()
export class HostSettlementChainService {
	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly quotes: RelayFeeQuoteService,
		private readonly escrowTerms: EscrowTermsService
	) {}

	withdrawalNonce(host: Address): Promise<bigint> {
		return this.client.readContract({
			...this.contract,
			functionName: 'hostWithdrawalNonceOf',
			args: [host],
		});
	}

	payoutNonce(host: Address): Promise<bigint> {
		return this.client.readContract({
			...this.contract,
			functionName: 'payoutNonceOf',
			args: [host],
		});
	}

	payoutPin(host: Address): Promise<PayoutPin> {
		return this.client.readContract({
			...this.contract,
			functionName: 'payoutOf',
			args: [host],
		});
	}

	async claimRoom(customer: Address, host: Address): Promise<ClaimRoom> {
		return claimRoomOf(
			await this.client.readContract({
				...this.contract,
				functionName: 'claimRoomOf',
				args: [customer, host],
			})
		);
	}

	async claimRoomMany(pairs: readonly ClaimPair[]): Promise<ClaimRoom[]> {
		if (pairs.length === 0) return [];
		const rooms = await this.client.multicall({
			allowFailure: false,
			deployless: this.client.chain?.contracts?.multicall3 === undefined,
			contracts: pairs.map(
				({ customer, host }) =>
					({
						...this.contract,
						functionName: 'claimRoomOf',
						args: [customer, host],
					}) as const
			),
		});
		return rooms.map(claimRoomOf);
	}

	hostEarnings(host: Address): Promise<HostEarnings> {
		return this.client.readContract({
			...this.contract,
			functionName: 'hostEarningsOf',
			args: [host],
		});
	}

	hostEarningsMany(hosts: readonly Address[]): Promise<HostEarnings[]> {
		return this.client.multicall({
			allowFailure: false,
			deployless: this.client.chain?.contracts?.multicall3 === undefined,
			contracts: hosts.map(
				(host) =>
					({
						...this.contract,
						functionName: 'hostEarningsOf',
						args: [host],
					}) as const
			),
		});
	}

	async simulateClaimBatch(
		items: readonly EscrowClaimItem[]
	): Promise<ClaimBatchSimulation> {
		try {
			const { result } = await this.client.simulateContract({
				...this.contract,
				account: this.config.get('settlement.relayerAddress'),
				functionName: 'claimBatch',
				args: [items],
			});
			return {
				paid: result,
				hostShare: hostShareBetween(
					0n,
					result,
					this.escrowTerms.platformMarkupBps
				),
				failure: null,
			};
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			return {
				paid: null,
				hostShare: null,
				failure: contractRevertReason(error),
			};
		}
	}

	private get contract() {
		return {
			address: this.config.get('settlement.escrowAddress'),
			abi: snapflowEscrowAbi,
		} as const;
	}

	async simulate(data: Hex, claims: number): Promise<SettlementSimulation> {
		const account = this.config.get('settlement.relayerAddress');
		const to = this.config.get('settlement.escrowAddress');
		let estimate: bigint;
		try {
			estimate = await this.client.estimateGas({ account, to, data });
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			return {
				gas: null,
				requiredFee: null,
				failure: callRevertReason(error, snapflowEscrowAbi),
			};
		}
		const paidGas = this.quotes.hostSettlementGas(claims);
		const requiredFee = this.quotes.cost(
			paidGas,
			await this.quotes.transactionPricing({ account, to, data, gas: paidGas })
		);
		if (requiredFee > MAX_RELAY_FEE) {
			return {
				gas: null,
				requiredFee: null,
				failure: HOST_SETTLEMENT_FAILURE.GAS_ABOVE_MAXIMUM_FEE,
			};
		}
		return {
			gas: maxBigInt(
				estimate,
				claimBatchGasFloor(data, claims, HOST_SETTLEMENT_GAS.WITHDRAWAL)
			),
			requiredFee,
			failure: null,
		};
	}
}
