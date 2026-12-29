/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import {
	encodeMultiSend,
	feePaidSafeCall,
	multiSendCallOnlyAddress,
	relayedSafeTransaction,
	type SafeCall,
	safeCallBatch,
	type WalletFeePayee,
	walletFeeBatch,
} from '@snapflow/contracts/safe';
import type { Address } from 'viem';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { RELAY_FEE_POLICY } from '../../constants/settlement.constants';
import {
	SPONSORED_UPKEEP,
	TeamWalletErrorCode,
	WALLET_GAS,
} from '../../constants/team-wallet.constants';
import type { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import {
	isDefinitiveRevert,
	settlementRefusalReason,
} from '../../utils/chain-error.util';
import { gasCostMicroUsd } from '../../utils/relay/gas-cost.util';
import type { WalletCallRefusal } from '../../utils/wallets/wallet-call-policy.util';
import {
	calldataGas,
	executionGas,
	PLACEHOLDER_SAFE_SIGNATURES,
	walletFeeCapMicroUsd,
} from '../../utils/wallets/wallet-gas.util';
import {
	type PasskeySigner,
	type RelayCall,
	type WalletDeployment,
	walletDeploymentCalls,
	walletRelayCall,
} from '../../utils/wallets/wallet-relay-call.util';
import {
	walletCompletesWithdrawal,
	walletUsdcOutflow,
} from '../../utils/wallets/wallet-usdc-outflow.util';
import { RelayFeeQuoteService } from '../relay/relay-fee-quote.service';
import {
	SafeWalletChainService,
	type SafeWalletState,
} from './safe-wallet-chain.service';

interface WalletFeeQuote {
	call: SafeCall;
	feeMicroUsd: bigint;
}

interface WalletFeeFunds {
	held: bigint;
	spare: bigint;
	callGas: bigint;
	outflow: bigint;
}

export type WalletFeeQuoteResult =
	| { quote: WalletFeeQuote; refusal: null }
	| { quote: null; refusal: WalletCallRefusal };

export type WalletRepayment =
	| { gasLimit: bigint; refusal: null }
	| { gasLimit: null; refusal: WalletCallRefusal };

export interface WalletFeeRequest {
	wallet: TeamWallet;
	undeployedSigners: readonly PasskeySigner[];
	call: SafeCall;
	state: SafeWalletState;
	nonce: bigint;
	sponsored: boolean;
}

type FeeWallet = Pick<TeamWallet, 'safeAddress'>;

const SPONSORED_FEE = 0n;

function unpaid(code: TeamWalletErrorCode, message: string): WalletRepayment {
	return { gasLimit: null, refusal: { code, message } };
}

function refused(
	code: TeamWalletErrorCode,
	message: string
): { quote: null; refusal: WalletCallRefusal } {
	return { quote: null, refusal: { code, message } };
}

@Injectable()
export class WalletFeeService {
	constructor(
		private readonly chain: SafeWalletChainService,
		private readonly fees: RelayFeeQuoteService,
		private readonly config: TypedConfigService
	) {}

	payee(): WalletFeePayee {
		return {
			usdc: this.config.get('settlement.usdcAddress'),
			relayer: this.config.get('settlement.relayerAddress'),
		};
	}

	movesNoFunds(call: SafeCall): boolean {
		return (
			walletFeeBatch(call, this.payee()) === null &&
			!walletCompletesWithdrawal(
				call,
				this.config.get('settlement.escrowAddress')
			) &&
			this.outflow(call) === 0n
		);
	}

	async cannotPayFee(safe: Address): Promise<boolean> {
		return (
			(await this.chain.usdcBalance(safe)) <
			MicroUsd.fromCents(SPONSORED_UPKEEP.WALLET_BELOW_CENTS).toBigInt()
		);
	}

	async quote(request: WalletFeeRequest): Promise<WalletFeeQuoteResult> {
		const { wallet, call, state, sponsored } = request;
		const safe = wallet.safeAddress;
		const [held, returning] = await this.funds(safe, call);
		const balance = held + returning;
		const outflow = this.outflow(call);
		if (sponsored ? balance < outflow : balance <= outflow) {
			return refused(
				TeamWalletErrorCode.INSUFFICIENT_FUNDS,
				sponsored
					? `The wallet holds ${MicroUsd.of(balance).toUsd()} USDC; the transaction moves ${MicroUsd.of(outflow).toUsd()} USDC`
					: `The wallet holds ${MicroUsd.of(balance).toUsd()} USDC; the transaction moves ${MicroUsd.of(outflow).toUsd()} USDC and its fee needs more`
			);
		}
		let callGas: bigint;
		try {
			callGas = executionGas(
				await this.chain.estimateCallGas(safe, call, state.safeDeployed),
				call.data
			);
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			return refused(
				TeamWalletErrorCode.SIMULATION_FAILED,
				`The transaction would fail: ${settlementRefusalReason(
					(await this.chain.batchFailure(safe, safeCallBatch(call))) ?? error
				)}`
			);
		}
		if (sponsored) {
			return { quote: { call, feeMicroUsd: SPONSORED_FEE }, refusal: null };
		}
		return this.feeQuote(request, {
			held,
			spare: balance - outflow,
			callGas,
			outflow,
		});
	}

	private async feeQuote(
		request: WalletFeeRequest,
		{ held, spare, callGas, outflow }: WalletFeeFunds
	): Promise<WalletFeeQuoteResult> {
		const { wallet, undeployedSigners, call, state, nonce } = request;
		const safe = wallet.safeAddress;
		const payee = this.payee();
		const calls = safeCallBatch(call);
		const deployment: WalletDeployment = {
			wallet,
			undeployedSigners,
			deploySafe: !state.safeDeployed,
		};
		const [deploymentGas, feeTransferGas] = await Promise.all([
			this.deploymentGas(deployment),
			this.chain.usdcTransferExecutionGas(
				safe,
				payee.relayer,
				spare < held ? spare : held
			),
		]);
		const placeholder = walletRelayCall({
			...deployment,
			safe,
			transaction: relayedSafeTransaction(
				feePaidSafeCall(calls, payee, spare),
				nonce
			),
			signatures: PLACEHOLDER_SAFE_SIGNATURES,
		});
		const gas =
			WALLET_GAS.TRANSACTION +
			calldataGas(placeholder.data) +
			deploymentGas +
			WALLET_GAS.SAFE_EXECUTION +
			callGas +
			feeTransferGas;
		const pricing = await this.fees.transactionPricing({
			account: payee.relayer,
			...placeholder,
			gas,
		});
		const feeMicroUsd = this.fees.cost(gas, pricing);
		if (feeMicroUsd > spare) {
			return refused(
				TeamWalletErrorCode.INSUFFICIENT_FUNDS,
				`The wallet holds ${MicroUsd.of(spare + outflow).toUsd()} USDC; the transaction and its fee need ${MicroUsd.of(outflow + feeMicroUsd).toUsd()} USDC`
			);
		}
		return {
			quote: { call: feePaidSafeCall(calls, payee, feeMicroUsd), feeMicroUsd },
			refusal: null,
		};
	}

	async refusal(
		wallet: FeeWallet,
		call: SafeCall,
		relay: RelayCall,
		sponsored: boolean
	): Promise<WalletCallRefusal | null> {
		return (await this.repayment(wallet, call, relay, sponsored)).refusal;
	}

	async repayment(
		wallet: FeeWallet,
		call: SafeCall,
		relay: RelayCall,
		sponsored: boolean
	): Promise<WalletRepayment> {
		const payee = this.payee();
		const batch = sponsored ? null : walletFeeBatch(call, payee);
		if (!sponsored && !batch) {
			return unpaid(
				TeamWalletErrorCode.FEE_INVALID,
				"The transaction does not end in its USDC fee to Snapflow's relayer; prepare it again"
			);
		}
		const required = this.outflow(call);
		const [held, returning] = await this.funds(wallet.safeAddress, call);
		const balance = held + returning;
		if (balance < required) {
			return unpaid(
				TeamWalletErrorCode.INSUFFICIENT_FUNDS,
				`The wallet holds ${MicroUsd.of(balance).toUsd()} USDC; the transaction and its fee need ${MicroUsd.of(required).toUsd()} USDC`
			);
		}
		const simulation = await this.chain.simulateRelay(
			wallet.safeAddress,
			relay
		);
		if (simulation.failure !== null) {
			return unpaid(
				TeamWalletErrorCode.SIMULATION_FAILED,
				`The transaction would fail: ${simulation.failure}`
			);
		}
		if (!batch) return { gasLimit: simulation.gas.limit, refusal: null };
		const pricing = await this.fees.transactionPricing({
			account: payee.relayer,
			...relay,
			gas: simulation.gas.used,
		});
		const cost = gasCostMicroUsd(simulation.gas.used, pricing);
		if (batch.feeMicroUsd < cost) {
			return unpaid(
				TeamWalletErrorCode.FEE_TOO_LOW,
				`The fee of ${MicroUsd.of(batch.feeMicroUsd).toUsd()} USDC no longer covers the ${MicroUsd.of(cost).toUsd()} USDC its gas costs now; prepare the transaction again`
			);
		}
		const cap = walletFeeCapMicroUsd(
			simulation.gas.limit,
			pricing,
			RELAY_FEE_POLICY.WALLET_FEE_CAP_BASIS_POINTS
		);
		if (batch.feeMicroUsd > cap) {
			return unpaid(
				TeamWalletErrorCode.FEE_ABOVE_CAP,
				`The fee of ${MicroUsd.of(batch.feeMicroUsd).toUsd()} USDC is above the ${MicroUsd.of(cap).toUsd()} USDC the relayer accepts for its gas now; prepare the transaction again`
			);
		}
		return { gasLimit: simulation.gas.limit, refusal: null };
	}

	private async deploymentGas(deployment: WalletDeployment): Promise<bigint> {
		const calls = walletDeploymentCalls(deployment);
		if (calls.length === 0) return 0n;
		const data = encodeMultiSend(calls);
		return executionGas(
			await this.chain.estimateRelayerGas({
				to: multiSendCallOnlyAddress,
				data,
			}),
			data
		);
	}

	private funds(
		safe: Address,
		call: SafeCall
	): Promise<readonly [held: bigint, returning: bigint]> {
		return Promise.all([
			this.chain.usdcBalance(safe),
			walletCompletesWithdrawal(
				call,
				this.config.get('settlement.escrowAddress')
			)
				? this.chain.pendingWithdrawal(safe)
				: 0n,
		]);
	}

	private outflow(call: SafeCall): bigint {
		return walletUsdcOutflow(call, {
			usdc: this.config.get('settlement.usdcAddress'),
			escrow: this.config.get('settlement.escrowAddress'),
		});
	}
}
