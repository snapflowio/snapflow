/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import {
	type BeforeApplicationShutdown,
	Inject,
	Injectable,
	Logger,
	type OnApplicationBootstrap,
} from '@nestjs/common';
import type { ObservableCallback } from '@opentelemetry/api';
import {
	type ImmutableRange,
	runtimeCodeHash,
	snapflowDepositRouterAbi,
	snapflowDepositRouterRuntimeCode,
	snapflowEscrowAbi,
	snapflowEscrowRuntimeCode,
} from '@snapflow/contracts/escrow';
import {
	snapflowSupplierPayoutsAbi,
	snapflowSupplierPayoutsRuntimeCode,
} from '@snapflow/contracts/payouts';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import {
	type Address,
	createPublicClient,
	type GetCodeReturnType,
	type Hex,
	isAddressEqual,
	type PublicClient,
} from 'viem';
import { privateKeyToAddress } from 'viem/accounts';
import { MACHINE_EXPOSURE_CEILING_CENTS } from '../../../billing/constants/machine-trust.constants';
import { fullJitterBackoffMilliseconds } from '../../../common/utils/concurrency/full-jitter-backoff.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	METRIC_NAME,
	METRIC_UNIT,
} from '../../../infra/metrics/constants/metrics.constants';
import { lazyInstrument } from '../../../infra/metrics/utils/snapflow-meter.util';
import { PAYOUT_REGISTRATION_SIGNATURE_SECONDS } from '../../constants/payout-registration.constants';
import {
	CHAIN_IDENTITY_RETRY_BACKOFF,
	SETTLEMENT_PUBLIC_CLIENT,
} from '../../constants/settlement.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { escrowTermsProblems } from '../../utils/escrow/escrow-terms-check.util';
import {
	endpointTransport,
	type SettlementRpcEndpoint,
	settlementRpcEndpoints,
} from '../../utils/settlement-rpc.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { SettlementTermsService } from './settlement-terms.service';

const EMPTY_BYTECODE = '0x';

interface ContractFingerprint {
	setting: string;
	label: string;
	address: Address;
	runtimeCode: { hash: Hex; immutableRanges: readonly ImmutableRange[] };
}

type EndpointChain = Pick<SettlementRpcEndpoint, 'origin'> & {
	chainId: number;
};

const unverifiedAge = lazyInstrument((meter) =>
	meter.createObservableGauge(
		METRIC_NAME.SETTLEMENT_CHAIN_IDENTITY_UNVERIFIED_AGE,
		{
			description:
				'How long the settlement chain ID and the escrow, deposit router and payouts bytecode have gone unconfirmed; 0 once confirmed',
			unit: METRIC_UNIT.SECONDS,
		}
	)
);

@Injectable()
export class ChainIdentityCheckService
	implements OnApplicationBootstrap, BeforeApplicationShutdown
{
	private readonly logger = new Logger(ChainIdentityCheckService.name);
	private readonly abort = new AbortController();
	private readonly startedAt = performance.now();
	#verified = false;

	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly alerts: SettlementAlertService,
		private readonly settlementTerms: SettlementTermsService
	) {}

	get verified(): boolean {
		return this.#verified;
	}

	private readonly observe: ObservableCallback = (result) => {
		result.observe(
			this.#verified
				? 0
				: (performance.now() - this.startedAt) / MILLISECONDS_PER_SECOND
		);
	};

	onApplicationBootstrap(): void {
		unverifiedAge().addCallback(this.observe);
		this.verify().catch((error: unknown) => {
			this.logger.error(
				`Settlement chain identity check stopped; settlement jobs stay stopped: ${errorMessage(error)}`
			);
		});
	}

	beforeApplicationShutdown(): void {
		this.abort.abort();
		unverifiedAge().removeCallback(this.observe);
	}

	private async verify(): Promise<void> {
		for (let attempt = 0; !this.abort.signal.aborted; attempt += 1) {
			const identity = await this.readIdentity();
			if (identity && (await this.conclude(...identity))) return;
			try {
				await sleep(
					fullJitterBackoffMilliseconds(attempt, CHAIN_IDENTITY_RETRY_BACKOFF),
					undefined,
					{ signal: this.abort.signal }
				);
			} catch (error) {
				if (this.abort.signal.aborted) return;
				throw error;
			}
		}
	}

	private fingerprints(): ContractFingerprint[] {
		return [
			{
				setting: 'SETTLEMENT_ESCROW_ADDRESS',
				label: 'escrow',
				address: this.config.get('settlement.escrowAddress'),
				runtimeCode: snapflowEscrowRuntimeCode,
			},
			{
				setting: 'SETTLEMENT_DEPOSIT_ROUTER_ADDRESS',
				label: 'deposit router',
				address: this.config.get('settlement.depositRouterAddress'),
				runtimeCode: snapflowDepositRouterRuntimeCode,
			},
			{
				setting: 'SETTLEMENT_SUPPLIER_PAYOUTS_ADDRESS',
				label: 'supplier payouts',
				address: this.config.get('settlement.supplierPayoutsAddress'),
				runtimeCode: snapflowSupplierPayoutsRuntimeCode,
			},
		];
	}

	private async readIdentity(): Promise<
		[EndpointChain[], GetCodeReturnType[]] | null
	> {
		try {
			return await Promise.all([
				this.endpointChains(),
				Promise.all(
					this.fingerprints().map(({ address }) =>
						this.client.getCode({ address })
					)
				),
			]);
		} catch (error) {
			this.logger.warn(
				`Could not confirm the settlement chain yet; settlement jobs wait and the check retries: ${errorMessage(error)}`
			);
			return null;
		}
	}

	private async endpointChains(): Promise<EndpointChain[]> {
		const chains: EndpointChain[] = [];
		const failures: unknown[] = [];
		await Promise.all(
			settlementRpcEndpoints(this.config).map(async (endpoint) => {
				const { origin } = endpoint;
				const client = createPublicClient({
					transport: endpointTransport(endpoint),
				});
				try {
					chains.push({ origin, chainId: await client.getChainId() });
				} catch (error) {
					failures.push(error);
					this.logger.warn(
						`${origin} did not say which chain it serves: ${errorMessage(error)}`
					);
				}
			})
		);
		if (chains.length === 0) {
			throw new AggregateError(
				failures,
				'No settlement RPC endpoint said which chain it serves'
			);
		}
		return chains;
	}

	private async conclude(
		chains: readonly EndpointChain[],
		bytecodes: readonly GetCodeReturnType[]
	): Promise<boolean> {
		const chainId = this.config.get('settlement.chainId');
		const misplaced = chains.filter((chain) => chain.chainId !== chainId);
		if (misplaced.length > 0) {
			await this.alerts.raise(
				SettlementAlertKind.CHAIN_IDENTITY_MISMATCH,
				`${misplaced.map((chain) => `The settlement RPC ${chain.origin} serves chain ${chain.chainId}`).join('; ')}, but SETTLEMENT_CHAIN_ID is ${chainId}. Settlement jobs stay stopped until the configuration is fixed and the service restarts.`
			);
			return true;
		}
		const fingerprints = this.fingerprints();
		for (const [index, fingerprint] of fingerprints.entries()) {
			const bytecode = bytecodes[index];
			if (!bytecode || bytecode === EMPTY_BYTECODE) {
				this.logger.warn(
					`${fingerprint.setting} ${fingerprint.address} has no contract code on chain ${chainId} yet; settlement jobs wait and the check retries`
				);
				return false;
			}
		}
		const mismatched = fingerprints.filter(
			({ runtimeCode }, index) =>
				runtimeCodeHash(
					bytecodes[index] ?? EMPTY_BYTECODE,
					runtimeCode.immutableRanges
				) !== runtimeCode.hash
		);
		if (mismatched.length > 0) {
			await this.alerts.raise(
				SettlementAlertKind.CHAIN_IDENTITY_MISMATCH,
				`${mismatched.map(({ setting, address, label }) => `${setting} ${address} runs different code than this release's ${label}`).join('; ')}. Settlement jobs stay stopped until the contracts of this release are deployed, the configuration points at them and the service restarts.`
			);
			return true;
		}
		const problems = await this.termsProblems(chainId).catch(
			(error: unknown) => {
				this.logger.warn(
					`Could not read the settlement terms yet; settlement jobs wait and the check retries: ${errorMessage(error)}`
				);
				return null;
			}
		);
		if (problems === null) return false;
		if (problems.length > 0) {
			await this.alerts.raise(
				SettlementAlertKind.CHAIN_IDENTITY_MISMATCH,
				`The settlement contracts do not match the configuration: ${problems.join('; ')}. Settlement jobs stay stopped until it is fixed and the service restarts.`
			);
			return true;
		}
		this.#verified = true;
		await this.alerts.clear(SettlementAlertKind.CHAIN_IDENTITY_MISMATCH);
		this.logger.log(
			`Settlement chain ${chainId}, escrow, deposit router and supplier payouts confirmed`
		);
		return true;
	}

	private async termsProblems(chainId: number): Promise<string[]> {
		const escrowAddress = this.config.get('settlement.escrowAddress');
		const relayer = this.config.get('settlement.relayerAddress');
		const escrow = { address: escrowAddress, abi: snapflowEscrowAbi } as const;
		const [domain, pauserRole, adminRole, governed, routerEscrow] =
			await Promise.all([
				this.client.readContract({ ...escrow, functionName: 'eip712Domain' }),
				this.client.readContract({ ...escrow, functionName: 'PAUSER_ROLE' }),
				this.client.readContract({
					...escrow,
					functionName: 'DEFAULT_ADMIN_ROLE',
				}),
				this.settlementTerms.governed(),
				this.client.readContract({
					address: this.config.get('settlement.depositRouterAddress'),
					abi: snapflowDepositRouterAbi,
					functionName: 'escrow',
				}),
			]);
		const [, name, version, domainChainId, verifyingContract] = domain;
		const payoutsTerms = await this.payoutsTerms(relayer);
		const [relayerIsGuardian, relayerIsAdmin] = await Promise.all([
			this.client.readContract({
				...escrow,
				functionName: 'hasRole',
				args: [pauserRole, relayer],
			}),
			this.client.readContract({
				...escrow,
				functionName: 'hasRole',
				args: [adminRole, relayer],
			}),
		]);
		const routerProblems = isAddressEqual(routerEscrow, escrowAddress)
			? []
			: [`the deposit router forwards to escrow ${routerEscrow}`];
		return [
			...routerProblems,
			...escrowTermsProblems({
				domain: { name, version, chainId: domainChainId, verifyingContract },
				chainId,
				escrowAddress,
				relayer,
				relayerIsGuardian,
				relayerIsAdmin,
				treasury: governed.treasury,
				collector: this.settlementTerms.collector,
				payoutsAddress: this.config.get('settlement.supplierPayoutsAddress'),
				usdcAddress: this.config.get('settlement.usdcAddress'),
				escrowToken: await this.client.readContract({
					...escrow,
					functionName: 'token',
				}),
				...payoutsTerms,
				payoutChangeDelaySeconds:
					this.settlementTerms.windows.payoutChangeDelaySeconds,
				withdrawalDelaySeconds:
					this.settlementTerms.windows.withdrawalDelaySeconds,
				signatureLifetimesSeconds: [
					PAYOUT_REGISTRATION_SIGNATURE_SECONDS.MAXIMUM_LIFETIME,
				],
				claimLimits: governed.claimLimits,
				maximumExposureMicroUsd: maxBigInt(
					MicroUsd.fromCents(
						MACHINE_EXPOSURE_CEILING_CENTS.PROBATIONARY
					).toBigInt(),
					MicroUsd.fromCents(
						MACHINE_EXPOSURE_CEILING_CENTS.ESTABLISHED
					).toBigInt(),
					MicroUsd.fromCents(MACHINE_EXPOSURE_CEILING_CENTS.HOST).toBigInt()
				),
			}),
		];
	}

	private async payoutsTerms(relayer: Address) {
		const payouts = {
			address: this.config.get('settlement.supplierPayoutsAddress'),
			abi: snapflowSupplierPayoutsAbi,
		} as const;
		const posterKey = this.config.get('settlement.posterPrivateKey');
		const posterAddress =
			posterKey === undefined ? null : privateKeyToAddress(posterKey);
		const [payoutsToken, guardianRole, posterRole] = await Promise.all([
			this.client.readContract({ ...payouts, functionName: 'token' }),
			this.client.readContract({ ...payouts, functionName: 'GUARDIAN_ROLE' }),
			this.client.readContract({ ...payouts, functionName: 'POSTER_ROLE' }),
		]);
		const [relayerIsPayoutsGuardian, posterHoldsRole] = await Promise.all([
			this.client.readContract({
				...payouts,
				functionName: 'hasRole',
				args: [guardianRole, relayer],
			}),
			posterAddress === null
				? null
				: this.client.readContract({
						...payouts,
						functionName: 'hasRole',
						args: [posterRole, posterAddress],
					}),
		]);
		return {
			payoutsToken,
			relayerIsPayoutsGuardian,
			poster:
				posterAddress === null || posterHoldsRole === null
					? null
					: { address: posterAddress, holdsRole: posterHoldsRole },
		};
	}
}
