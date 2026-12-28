/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable } from '@nestjs/common';
import { type Address, isAddressEqual } from 'viem';
import {
	SETTLEMENT_POSTER_WALLET,
	SETTLEMENT_RELAYER_WALLET,
} from '../../constants/settlement.constants';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import type { RelayerWallet } from '../../providers/relayer-wallet.provider';

const POSTER_KINDS: ReadonlySet<SettlementTransactionKind> = new Set([
	SettlementTransactionKind.EARNINGS_POSTING,
	SettlementTransactionKind.EARNINGS_REDUCTION,
]);

@Injectable()
export class OperatorWalletsService {
	constructor(
		@Inject(SETTLEMENT_RELAYER_WALLET) private readonly relayer: RelayerWallet,
		@Inject(SETTLEMENT_POSTER_WALLET) private readonly poster: RelayerWallet
	) {}

	get all(): readonly RelayerWallet[] {
		return [this.relayer, this.poster];
	}

	forKind(kind: SettlementTransactionKind): RelayerWallet {
		return POSTER_KINDS.has(kind) ? this.poster : this.relayer;
	}

	signerOf(address: Address): RelayerWallet | null {
		return (
			this.all.find(({ account }) =>
				isAddressEqual(account.address, address)
			) ?? null
		);
	}
}
