/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { z } from 'zod';
import {
	DEVELOPMENT_ONLY,
	PRODUCTION_ONLY,
} from '../../constants/deployment-environment.constants';
import {
	DEFAULT_INDEXER_RANGES_PER_RUN,
	DEFAULT_LARGE_DEPOSIT_CONFIRMATION_SECONDS,
	DEFAULT_LOG_BLOCK_RANGE,
	DEFAULT_SETTLEMENT_CONFIRMATION_SECONDS,
	DEFAULT_UNSIGNED_USAGE_WRITE_OFF_DAYS,
	MAXIMUM_INDEXER_RANGES_PER_RUN,
	MAXIMUM_LOG_BLOCK_RANGE,
	SETTLEMENT_CHAIN_IDS,
} from '../../constants/settlement-chain.constants';
import {
	evmAddressText,
	httpUrlText,
	integerChoiceText,
	nonNegativeIntegerText,
	positiveIntegerText,
	privateKeyText,
	secretUrlText,
	text,
} from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const settlementEnvironment = defineEnvironment(
	{
		title: 'Settlement',
		description:
			'The USDC escrow on Base that customers fund and Snapflow collects from, the supplier payouts contract that pays hosts',
	},
	{
		SETTLEMENT_CHAIN_ID: environmentVariable(
			integerChoiceText(SETTLEMENT_CHAIN_IDS),
			{
				description: `EIP-155 chain id of the escrow: ${SETTLEMENT_CHAIN_IDS.join(', ')} (Base, Base Sepolia, local anvil); hosted deployments refuse the local chain.`,
			}
		),
		SETTLEMENT_RPC_URL: environmentVariable(secretUrlText(), {
			description:
				'JSON-RPC endpoint of the settlement chain; it may carry the provider key in its path, its query or as credentials, so only its origin is ever logged.',
			secret: true,
		}),
		SETTLEMENT_RPC_FALLBACK_URL: environmentVariable(
			secretUrlText().optional(),
			{
				description:
					'Second JSON-RPC endpoint of the settlement chain, from another provider; it answers whenever SETTLEMENT_RPC_URL fails. It may carry a provider key in the same way.',
				secret: true,
			}
		),
		SETTLEMENT_ESCROW_ADDRESS: environmentVariable(evmAddressText(), {
			description: 'Address of the deployed SnapflowEscrow contract.',
		}),
		SETTLEMENT_DEPOSIT_ROUTER_ADDRESS: environmentVariable(evmAddressText(), {
			description:
				'Address of the deployed SnapflowDepositRouter contract that relays permit and authorization deposits and runs auto top-up into the escrow.',
		}),
		SETTLEMENT_ESCROW_DEPLOYMENT_BLOCK: environmentVariable(
			nonNegativeIntegerText().default(0),
			{
				description:
					'Block the escrow was deployed in; the event indexer starts there instead of scanning the whole chain.',
			}
		),
		SETTLEMENT_SUPPLIER_PAYOUTS_ADDRESS: environmentVariable(evmAddressText(), {
			description:
				'Address of the deployed SnapflowSupplierPayouts contract that every escrow claim pays into and that holds host earnings until they unlock.',
		}),
		SETTLEMENT_SUPPLIER_PAYOUTS_DEPLOYMENT_BLOCK: environmentVariable(
			nonNegativeIntegerText().default(0),
			{
				description:
					'Block the supplier payouts contract was deployed in; the event indexer starts there for that contract.',
			}
		),
		SETTLEMENT_LOG_BLOCK_RANGE: environmentVariable(
			positiveIntegerText()
				.pipe(z.number().max(MAXIMUM_LOG_BLOCK_RANGE))
				.prefault(String(DEFAULT_LOG_BLOCK_RANGE)),
			{
				description: `Most blocks one eth_getLogs request may span, and the blocks the escrow indexer records per transaction (at most ${MAXIMUM_LOG_BLOCK_RANGE}). Requests start at this range and shrink automatically when the RPC provider rejects it, then grow back; set it to the provider's documented limit to avoid the first rejection.`,
			}
		),
		SETTLEMENT_INDEXER_RANGES_PER_RUN: environmentVariable(
			positiveIntegerText()
				.pipe(z.number().max(MAXIMUM_INDEXER_RANGES_PER_RUN))
				.prefault(String(DEFAULT_INDEXER_RANGES_PER_RUN)),
			{
				description: `Block ranges of SETTLEMENT_LOG_BLOCK_RANGE the escrow indexer records per run (at most ${MAXIMUM_INDEXER_RANGES_PER_RUN}); raise it to catch up faster after an outage.`,
			}
		),
		SETTLEMENT_CONFIRMATION_SECONDS: environmentVariable(
			nonNegativeIntegerText().prefault(
				String(DEFAULT_SETTLEMENT_CONFIRMATION_SECONDS)
			),
			{
				description: `Seconds of blocks the settlement chain must build on an escrow event before Snapflow indexes it, converted to blocks with the measured block time; deposits below the large deposit threshold count as credit then, while withdrawals, claims and other movements also wait for the chain's safe block. Default ${DEFAULT_SETTLEMENT_CONFIRMATION_SECONDS}; development may lower it to index the local chain at once.`,
				allowedIn: DEVELOPMENT_ONLY,
			}
		),
		SETTLEMENT_LARGE_DEPOSIT_CONFIRMATION_SECONDS: environmentVariable(
			nonNegativeIntegerText().prefault(
				String(DEFAULT_LARGE_DEPOSIT_CONFIRMATION_SECONDS)
			),
			{
				description: `Seconds of blocks the settlement chain must build on a large deposit before it counts as credit, converted to blocks with the measured block time; large deposits also wait for the chain's finalized block. Default ${DEFAULT_LARGE_DEPOSIT_CONFIRMATION_SECONDS} (L1 finality); at least SETTLEMENT_CONFIRMATION_SECONDS.`,
				allowedIn: DEVELOPMENT_ONLY,
			}
		),
		SETTLEMENT_USDC_ADDRESS: environmentVariable(evmAddressText(), {
			description: 'Address of the USDC token the escrow settles in.',
		}),
		SETTLEMENT_RELAYER_ADDRESS: environmentVariable(evmAddressText(), {
			description:
				"Address of Snapflow's relayer wallet. It sends the hourly escrow collection, the daily host auto-withdraw and the host withdrawals asked for in the dashboard, and is the guardian of the escrow and the payouts contract.",
		}),
		SETTLEMENT_RELAYER_PRIVATE_KEY: environmentVariable(
			privateKeyText().optional(),
			{
				description:
					'Key of the relayer wallet (SETTLEMENT_RELAYER_ADDRESS) that collects from the escrow, relays wallet transactions and pays out host earnings, paying their gas in ETH; required wherever the worker runs.',
				secret: true,
			}
		),
		SETTLEMENT_POSTER_PRIVATE_KEY: environmentVariable(
			privateKeyText().optional(),
			{
				description:
					"Key of the poster wallet that holds the payouts contract's poster role and alone sends postEarnings and reduceLocked; separate from the relayer key and required wherever the worker runs.",
				secret: true,
			}
		),
		HOST_AUTO_WITHDRAW_INTERVAL_SECONDS: environmentVariable(
			positiveIntegerText().prefault(String(SECONDS_PER_DAY)),
			{
				description: `Seconds between the runs that pay every host's unlocked earnings at or above the host payout minimum to its pinned payout address, with Snapflow paying the gas. Default ${SECONDS_PER_DAY} (24 hours).`,
			}
		),
		UNSIGNED_USAGE_WRITE_OFF_DAYS: environmentVariable(
			positiveIntegerText().prefault(
				String(DEFAULT_UNSIGNED_USAGE_WRITE_OFF_DAYS)
			),
			{
				description: `Days usage may stay unpaid, with no voucher signed for it and no deposit by the team since, before it is written off as bad debt and released from the host's accrued earnings; usage of deleted or sanctioned teams is written off at once, and nothing ages while the escrow is frozen or the team wallet is suspended. Default ${DEFAULT_UNSIGNED_USAGE_WRITE_OFF_DAYS}.`,
			}
		),
		SETTLEMENT_ALERTMANAGER_URL: environmentVariable(httpUrlText().optional(), {
			description:
				'Alertmanager that receives settlement alerts as critical alerts and pages through its receivers: failed or missed collections, postings held at the limit, ledger drift, an unreachable chain, a relayer wallet low on gas and relayer transactions stuck pending. Without it (development only) alerts are only logged.',
			requiredIn: PRODUCTION_ONLY,
		}),
		SETTLEMENT_ETH_USD_FEED_ADDRESS: environmentVariable(
			evmAddressText().optional(),
			{
				description:
					'Chainlink ETH/USD price feed (AggregatorV3Interface) on the settlement chain, read to price relay fees in USDC.',
				requiredIn: PRODUCTION_ONLY,
			}
		),
		SETTLEMENT_ETH_USD_PRICE: environmentVariable(
			positiveIntegerText().optional(),
			{
				description:
					'Fixed ETH price in whole US dollars used to price relay fees where the chain has no price feed (the local chain); SETTLEMENT_ETH_USD_FEED_ADDRESS takes precedence.',
				allowedIn: DEVELOPMENT_ONLY,
			}
		),
		WALLETCONNECT_PROJECT_ID: environmentVariable(text().optional(), {
			description:
				'Public WalletConnect project id from dashboard.walletconnect.com; with it the dashboard can link phone wallets by QR code, without it only browser wallets connect.',
		}),
	}
);
