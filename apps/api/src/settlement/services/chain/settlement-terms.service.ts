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
import {
	type PostingLimit,
	snapflowSupplierPayoutsAbi,
} from '@snapflow/contracts/payouts';
import type { Address, PublicClient } from 'viem';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { ESCROW_TERMS } from '../../constants/escrow.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';

export interface SettlementWindows {
	withdrawalDelaySeconds: number;
	claimWindowSeconds: number;
	signerThawSeconds: number;
	releaseDelaySeconds: number;
	payoutChangeDelaySeconds: number;
}

export interface SettlementTerms {
	collector: Address;
	windows: SettlementWindows;
}

export interface SettlementGovernedTerms {
	treasury: Address;
	claimLimits: ClaimLimits;
	depositCaps: DepositCaps;
	postingLimit: PostingLimit;
}

interface GovernedReading {
	terms: SettlementGovernedTerms;
	refreshAt: number;
}

@Injectable()
export class SettlementTermsService implements OnModuleInit {
	private readonly logger = new Logger(SettlementTermsService.name);
	#terms: SettlementTerms | null = null;
	#governed: GovernedReading | null = null;
	#refreshing: Promise<SettlementGovernedTerms> | null = null;

	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService
	) {}

	async onModuleInit(): Promise<void> {
		const [terms] = await Promise.all([this.readTerms(), this.governed()]);
		this.#terms = terms;
	}

	get terms(): SettlementTerms {
		if (this.#terms === null) {
			throw new Error('Settlement terms are read when the application boots');
		}
		return this.#terms;
	}

	get collector(): Address {
		return this.terms.collector;
	}

	get windows(): SettlementWindows {
		return this.terms.windows;
	}

	governed(): Promise<SettlementGovernedTerms> {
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

	private get escrow() {
		return {
			address: this.config.get('settlement.escrowAddress'),
			abi: snapflowEscrowAbi,
		} as const;
	}

	private get payouts() {
		return {
			address: this.config.get('settlement.supplierPayoutsAddress'),
			abi: snapflowSupplierPayoutsAbi,
		} as const;
	}

	private async readTerms(): Promise<SettlementTerms> {
		const escrow = this.escrow;
		const payouts = this.payouts;
		const [
			collector,
			withdrawalDelay,
			claimWindow,
			signerThawPeriod,
			releaseDelay,
			payoutChangeDelay,
		] = await Promise.all([
			this.client.readContract({ ...escrow, functionName: 'collector' }),
			this.client.readContract({ ...escrow, functionName: 'withdrawalDelay' }),
			this.client.readContract({ ...escrow, functionName: 'claimWindow' }),
			this.client.readContract({
				...escrow,
				functionName: 'signerThawPeriod',
			}),
			this.client.readContract({ ...payouts, functionName: 'releaseDelay' }),
			this.client.readContract({
				...payouts,
				functionName: 'payoutChangeDelay',
			}),
		]);
		return {
			collector,
			windows: {
				withdrawalDelaySeconds: Number(withdrawalDelay),
				claimWindowSeconds: Number(claimWindow),
				signerThawSeconds: Number(signerThawPeriod),
				releaseDelaySeconds: Number(releaseDelay),
				payoutChangeDelaySeconds: Number(payoutChangeDelay),
			},
		};
	}

	private async readGoverned(): Promise<SettlementGovernedTerms> {
		const refreshAt = () =>
			Date.now() + ESCROW_TERMS.GOVERNED_REFRESH_MILLISECONDS;
		try {
			const escrow = this.escrow;
			const payouts = this.payouts;
			const [treasury, claimLimits, depositCaps, postingLimit] =
				await Promise.all([
					this.client.readContract({ ...payouts, functionName: 'treasury' }),
					this.client.readContract({ ...escrow, functionName: 'claimLimits' }),
					this.client.readContract({ ...escrow, functionName: 'depositCaps' }),
					this.client.readContract({
						...payouts,
						functionName: 'postingLimit',
					}),
				]);
			const terms = { treasury, claimLimits, depositCaps, postingLimit };
			this.#governed = { terms, refreshAt: refreshAt() };
			return terms;
		} catch (error) {
			if (!this.#governed) throw error;
			this.logger.warn(
				`Could not read the treasury, claim limits, deposit caps and posting limit; keeping the last reading: ${errorMessage(error)}`
			);
			this.#governed = { ...this.#governed, refreshAt: refreshAt() };
			return this.#governed.terms;
		}
	}
}
