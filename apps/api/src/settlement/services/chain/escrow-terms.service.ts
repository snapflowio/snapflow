/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
	type ClaimLimits,
	type DepositCaps,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import type { Address, PublicClient } from 'viem';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { ESCROW_TERMS } from '../../constants/escrow.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';

export interface EscrowWindows {
	withdrawalDelaySeconds: number;
	claimWindowSeconds: number;
	signerThawSeconds: number;
	payoutChangeDelaySeconds: number;
}

export interface EscrowTerms {
	platformHost: Address;
	platformMarkupBps: number;
	windows: EscrowWindows;
}

export interface EscrowGovernedTerms {
	feeReceiver: Address;
	claimLimits: ClaimLimits;
	depositCaps: DepositCaps;
}

interface GovernedReading {
	terms: EscrowGovernedTerms;
	refreshAt: number;
}

@Injectable()
export class EscrowTermsService implements OnModuleInit {
	private readonly logger = new Logger(EscrowTermsService.name);
	#terms: EscrowTerms | null = null;
	#governed: GovernedReading | null = null;
	#refreshing: Promise<EscrowGovernedTerms> | null = null;

	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService
	) {}

	async onModuleInit(): Promise<void> {
		const [terms] = await Promise.all([this.readTerms(), this.governed()]);
		this.#terms = terms;
	}

	get terms(): EscrowTerms {
		if (this.#terms === null) {
			throw new Error('Escrow terms are read when the application boots');
		}
		return this.#terms;
	}

	get platformMarkupBps(): number {
		return this.terms.platformMarkupBps;
	}

	get platformHost(): Address {
		return this.terms.platformHost;
	}

	get windows(): EscrowWindows {
		return this.terms.windows;
	}

	governed(): Promise<EscrowGovernedTerms> {
		if (this.#governed && Date.now() < this.#governed.refreshAt) {
			return Promise.resolve(this.#governed.terms);
		}
		this.#refreshing ??= this.readGoverned().finally(() => {
			this.#refreshing = null;
		});
		return this.#refreshing;
	}

	invalidateGoverned(): void {
		if (this.#governed) this.#governed = { ...this.#governed, refreshAt: 0 };
	}

	private get contract() {
		return {
			address: this.config.get('settlement.escrowAddress'),
			abi: snapflowEscrowAbi,
		} as const;
	}

	private async readTerms(): Promise<EscrowTerms> {
		const contract = this.contract;
		const [
			platformMarkupBps,
			withdrawalDelay,
			claimWindow,
			signerThawPeriod,
			payoutChangeDelay,
		] = await Promise.all([
			this.client.readContract({
				...contract,
				functionName: 'platformMarkupBps',
			}),
			this.client.readContract({
				...contract,
				functionName: 'withdrawalDelay',
			}),
			this.client.readContract({ ...contract, functionName: 'claimWindow' }),
			this.client.readContract({
				...contract,
				functionName: 'signerThawPeriod',
			}),
			this.client.readContract({
				...contract,
				functionName: 'payoutChangeDelay',
			}),
		]);
		return {
			platformHost: contract.address,
			platformMarkupBps,
			windows: {
				withdrawalDelaySeconds: Number(withdrawalDelay),
				claimWindowSeconds: Number(claimWindow),
				signerThawSeconds: Number(signerThawPeriod),
				payoutChangeDelaySeconds: Number(payoutChangeDelay),
			},
		};
	}

	private async readGoverned(): Promise<EscrowGovernedTerms> {
		const refreshAt = () =>
			Date.now() + ESCROW_TERMS.GOVERNED_REFRESH_MILLISECONDS;
		try {
			const contract = this.contract;
			const [feeReceiver, claimLimits, depositCaps] = await Promise.all([
				this.client.readContract({ ...contract, functionName: 'feeReceiver' }),
				this.client.readContract({ ...contract, functionName: 'claimLimits' }),
				this.client.readContract({ ...contract, functionName: 'depositCaps' }),
			]);
			const terms = { feeReceiver, claimLimits, depositCaps };
			this.#governed = { terms, refreshAt: refreshAt() };
			return terms;
		} catch (error) {
			if (!this.#governed) throw error;
			this.logger.warn(
				`Could not read the escrow's fee receiver, claim limits and deposit caps; keeping the last reading: ${errorMessage(error)}`
			);
			this.#governed = { ...this.#governed, refreshAt: refreshAt() };
			return this.#governed.terms;
		}
	}
}
