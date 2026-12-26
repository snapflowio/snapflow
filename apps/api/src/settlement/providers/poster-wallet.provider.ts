/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FactoryProvider } from '@nestjs/common';
import { createWalletClient, isAddressEqual } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	SETTLEMENT_CHAINS,
	SETTLEMENT_POSTER_WALLET,
} from '../constants/settlement.constants';
import { settlementTransport } from '../utils/settlement-rpc.util';
import type { RelayerWallet } from './relayer-wallet.provider';

export const posterWalletProvider: FactoryProvider<RelayerWallet> = {
	provide: SETTLEMENT_POSTER_WALLET,
	inject: [TypedConfigService],
	useFactory: (config: TypedConfigService): RelayerWallet => {
		const privateKey = config.get('settlement.posterPrivateKey');
		if (privateKey === undefined) {
			throw new Error(
				'SETTLEMENT_POSTER_PRIVATE_KEY is required where scheduled jobs run'
			);
		}
		const account = privateKeyToAccount(privateKey);
		const relayer = config.get('settlement.relayerAddress');
		if (isAddressEqual(account.address, relayer)) {
			throw new Error(
				`SETTLEMENT_POSTER_PRIVATE_KEY is the key of SETTLEMENT_RELAYER_ADDRESS ${relayer}; the poster and the relayer must be different wallets`
			);
		}
		return createWalletClient({
			account,
			chain: SETTLEMENT_CHAINS[config.get('settlement.chainId')],
			transport: settlementTransport(config),
		});
	},
};
