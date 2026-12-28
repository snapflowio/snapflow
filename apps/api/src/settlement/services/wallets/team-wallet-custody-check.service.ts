/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { isAddressEqual } from 'viem';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import {
	CUSTODY_CHECK_FAILURE,
	type CustodyCheckFailure,
	TEAM_SAFE_SINGLETON,
	TEAM_WALLET_CUSTODY_CHECK,
	TeamWalletErrorCode,
} from '../../constants/team-wallet.constants';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import { snapflowControlledAmong } from '../../queries/wallets/snapflow-controlled-addresses.query';
import { registeredTeamWalletOwners } from '../../queries/wallets/team-wallet-custody.query';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import { custodyFailure } from '../../utils/wallets/team-wallet-custody.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { SafeWalletChainService } from './safe-wallet-chain.service';

@Injectable()
export class TeamWalletCustodyCheckService {
	private readonly logger = new Logger(TeamWalletCustodyCheckService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly chain: SafeWalletChainService,
		private readonly terms: SettlementTermsService,
		private readonly alerts: SettlementAlertService
	) {}

	async assertRelayable(wallet: TeamWallet): Promise<void> {
		const failure = await this.verify(wallet);
		if (failure === null) return;
		throw new ConflictException({
			code: TeamWalletErrorCode.CUSTODY_CHECK_FAILED,
			message: `Snapflow relays nothing for this team wallet: ${failure}. Contact support to review it.`,
		});
	}

	async verify(wallet: TeamWallet): Promise<CustodyCheckFailure | null> {
		const failure = await this.check(wallet);
		await this.entityManager.fork().transactional(async (manager) => {
			await manager.nativeUpdate(
				TeamWallet,
				{ id: wallet.id },
				{
					custodyCheckFailedAt:
						failure === null
							? null
							: (wallet.custodyCheckFailedAt ?? (await databaseNow(manager))),
				}
			);
		});
		if (failure === null) {
			if (wallet.custodyCheckFailedAt !== null) {
				await this.alerts.clear(
					SettlementAlertKind.CUSTODY_CHECK_FAILED,
					wallet.safeAddress
				);
			}
		} else {
			await this.alerts.raise(
				SettlementAlertKind.CUSTODY_CHECK_FAILED,
				`Team wallet ${wallet.safeAddress} of organization ${wallet.organizationId} failed its custody check: ${failure}; Snapflow refuses its relays`,
				wallet.safeAddress
			);
		}
		return failure;
	}

	async checkAll(): Promise<void> {
		let after: string | null = null;
		let failed = 0;
		for (;;) {
			const wallets: TeamWallet[] = await this.entityManager.fork().find(
				TeamWallet,
				{
					chainId: this.config.get('settlement.chainId'),
					deployedAt: { $ne: null },
					...(after === null ? {} : { id: { $gt: after } }),
				},
				{
					orderBy: { id: QueryOrder.ASC },
					limit: TEAM_WALLET_CUSTODY_CHECK.BATCH_SIZE,
				}
			);
			for (const wallet of wallets) {
				scopedAbortSignal()?.throwIfAborted();
				try {
					await this.verify(wallet);
				} catch (error) {
					if (isChainUnreachable(error)) throw error;
					failed += 1;
					this.logger.error(
						`Checking the custody of team wallet ${wallet.safeAddress} failed`,
						error
					);
				}
			}
			if (wallets.length < TEAM_WALLET_CUSTODY_CHECK.BATCH_SIZE) break;
			after = wallets[wallets.length - 1].id;
		}
		if (failed > 0) {
			throw new Error(`The custody of ${failed} team wallets was not checked`);
		}
	}

	private async check(wallet: TeamWallet): Promise<CustodyCheckFailure | null> {
		const singleton = await this.chain.singleton(wallet.safeAddress);
		if (singleton === null) return null;
		if (!isAddressEqual(singleton, TEAM_SAFE_SINGLETON)) {
			return CUSTODY_CHECK_FAILURE.SINGLETON_CHANGED;
		}
		const reading = await this.chain.custody(wallet.safeAddress);
		const manager = this.entityManager.fork();
		const { treasury } = await this.terms.governed();
		const [snapflowControlled, registeredOwners] = await Promise.all([
			snapflowControlledAmong(
				manager,
				[configuredEscrow(this.config), configuredPayouts(this.config)],
				{
					relayer: this.config.get('settlement.relayerAddress'),
					treasury,
					collector: this.terms.collector,
				},
				reading.owners
			),
			registeredTeamWalletOwners(manager, wallet),
		]);
		return custodyFailure(reading, { snapflowControlled, registeredOwners });
	}
}
