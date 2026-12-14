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
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { GetCodeReturnType, PublicClient } from 'viem';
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
import { SettingsService } from '../../../settings/services/settings.service';
import { HOST_WITHDRAWAL_SIGNATURE_SECONDS } from '../../constants/host-settlement.constants';
import { PAYOUT_REGISTRATION_SIGNATURE_SECONDS } from '../../constants/payout-registration.constants';
import {
	CHAIN_IDENTITY_RETRY_BACKOFF,
	SETTLEMENT_PUBLIC_CLIENT,
} from '../../constants/settlement.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { escrowTermsProblems } from '../../utils/escrow/escrow-terms-check.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { EscrowTermsService } from './escrow-terms.service';

const EMPTY_BYTECODE = '0x';

const unverifiedAge = lazyInstrument((meter) =>
	meter.createObservableGauge(
		METRIC_NAME.SETTLEMENT_CHAIN_IDENTITY_UNVERIFIED_AGE,
		{
			description:
				'How long the settlement chain ID and escrow bytecode have gone unconfirmed; 0 once confirmed',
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
		private readonly escrowTerms: EscrowTermsService,
		private readonly settings: SettingsService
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

	private async readIdentity() {
		try {
			return await Promise.all([
				this.client.getChainId(),
				this.client.getCode({
					address: this.config.get('settlement.escrowAddress'),
				}),
			]);
		} catch (error) {
			this.logger.warn(
				`Could not confirm the settlement chain yet; settlement jobs wait and the check retries: ${errorMessage(error)}`
			);
			return null;
		}
	}

	private async conclude(
		chainId: number,
		bytecode: GetCodeReturnType
	): Promise<boolean> {
		const expectedChainId = this.config.get('settlement.chainId');
		if (chainId !== expectedChainId) {
			await this.alerts.raise(
				SettlementAlertKind.CHAIN_IDENTITY_MISMATCH,
				`SETTLEMENT_RPC_URL serves chain ${chainId}, but SETTLEMENT_CHAIN_ID is ${expectedChainId}. Settlement jobs stay stopped until the configuration is fixed and the service restarts.`
			);
			return true;
		}
		if (!bytecode || bytecode === EMPTY_BYTECODE) {
			this.logger.warn(
				`SETTLEMENT_ESCROW_ADDRESS ${this.config.get('settlement.escrowAddress')} has no contract code on chain ${chainId} yet; settlement jobs wait and the check retries`
			);
			return false;
		}
		const problems = await this.termsProblems(chainId).catch(
			(error: unknown) => {
				this.logger.warn(
					`Could not read the escrow terms yet; settlement jobs wait and the check retries: ${errorMessage(error)}`
				);
				return null;
			}
		);
		if (problems === null) return false;
		if (problems.length > 0) {
			await this.alerts.raise(
				SettlementAlertKind.CHAIN_IDENTITY_MISMATCH,
				`The escrow does not match the settlement configuration: ${problems.join('; ')}. Settlement jobs stay stopped until it is fixed and the service restarts.`
			);
			return true;
		}
		this.#verified = true;
		this.logger.log(`Settlement chain ${chainId} and escrow confirmed`);
		return true;
	}

	private async termsProblems(chainId: number): Promise<string[]> {
		const escrowAddress = this.config.get('settlement.escrowAddress');
		const relayer = this.config.get('settlement.relayerAddress');
		const escrow = { address: escrowAddress, abi: snapflowEscrowAbi } as const;
		const [domain, pauserRole, adminRole, governed, settings] =
			await Promise.all([
				this.client.readContract({ ...escrow, functionName: 'eip712Domain' }),
				this.client.readContract({ ...escrow, functionName: 'PAUSER_ROLE' }),
				this.client.readContract({
					...escrow,
					functionName: 'DEFAULT_ADMIN_ROLE',
				}),
				this.escrowTerms.governed(),
				this.settings.get(),
			]);
		const [, name, version, domainChainId, verifyingContract] = domain;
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
		return escrowTermsProblems({
			domain: { name, version, chainId: domainChainId, verifyingContract },
			chainId,
			escrowAddress,
			relayer,
			relayerIsGuardian,
			relayerIsAdmin,
			feeReceiver: governed.feeReceiver,
			payoutChangeDelaySeconds:
				this.escrowTerms.windows.payoutChangeDelaySeconds,
			signatureLifetimesSeconds: [
				HOST_WITHDRAWAL_SIGNATURE_SECONDS.MAXIMUM_LIFETIME,
				PAYOUT_REGISTRATION_SIGNATURE_SECONDS.MAXIMUM_LIFETIME,
			],
			claimLimits: governed.claimLimits,
			maximumHostFloatMicroUsd: maxBigInt(
				MicroUsd.fromCents(
					settings.exposureCeilingProbationaryCents
				).toBigInt(),
				MicroUsd.fromCents(settings.exposureCeilingEstablishedCents).toBigInt(),
				MicroUsd.fromCents(settings.exposureCeilingHostCents).toBigInt()
			),
		});
	}
}
