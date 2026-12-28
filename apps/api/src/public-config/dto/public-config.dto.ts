/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { socialProviderSchema } from '../../auth/constants/social-provider.constants';
import { SETTLEMENT_CHAIN_IDS } from '../../config/constants/settlement-chain.constants';
import {
	publicLegalDocumentSchema,
	publicLegalEntitySchema,
} from '../../legal/dto/public-legal-config.dto';
import { signupModeSchema } from '../../settings/enums/signup-mode.enum';

const publicSettlementConfigSchema = contract(
	'PublicSettlementConfig',
	z.object({
		chainId: z
			.literal(SETTLEMENT_CHAIN_IDS)
			.meta({ description: 'EIP-155 chain id of the settlement chain' }),
		escrowAddress: z
			.string()
			.meta({ description: 'Address of the USDC escrow contract' }),
		depositRouterAddress: z.string().meta({
			description:
				'Address of the deposit router that relays permit and authorization deposits and runs auto top-up; customers approve it to spend their USDC',
		}),
		usdcAddress: z.string().meta({ description: 'Address of the USDC token' }),
		supplierPayoutsAddress: z.string().meta({
			description:
				'Address of the supplier payouts contract on the settlement chain, where Snapflow posts host earnings and hosts withdraw them',
		}),
		walletConnectProjectId: z.string().nullable().meta({
			description:
				'WalletConnect project id the dashboard links phone wallets with; null when phone wallets are off',
		}),
		unsignedUsageWriteOffDays: z.int().meta({
			description:
				'Days after which usage a customer never signed a voucher for and never funded is written off; hosts are not paid for written-off usage',
		}),
	})
);

const publicAnalyticsConfigSchema = contract(
	'PublicAnalyticsConfig',
	z.object({
		projectKey: z
			.string()
			.meta({ description: 'Public PostHog project API key' }),
		host: z.string().meta({ description: 'PostHog ingestion origin' }),
	})
);

const publicHumanVerificationConfigSchema = contract(
	'PublicHumanVerificationConfig',
	z.object({
		siteKey: z.string().meta({ description: 'Cloudflare Turnstile sitekey' }),
		action: z.string().meta({
			description:
				'Turnstile action the widget must send; the API rejects tokens issued for another action',
		}),
	})
);

const publicLegalConfigSchema = contract(
	'PublicLegalConfig',
	z.object({
		documents: z.array(publicLegalDocumentSchema).meta({
			description:
				'Every legal document with its version in effect and the next announced version',
		}),
		entity: publicLegalEntitySchema,
		dmcaRestoreAfterBusinessDays: z.int().meta({
			description:
				'Business days after a DMCA counter-notice before counter-noticed material is restored (17 USC 512(g)(2)(C))',
		}),
		dmcaRestoreByBusinessDays: z.int().meta({
			description:
				'Business days after a DMCA counter-notice by which counter-noticed material must be restored (17 USC 512(g)(2)(C))',
		}),
	})
);

export const publicConfigSchema = contract(
	'PublicConfig',
	z.object({
		signupMode: signupModeSchema.meta({
			description:
				'How new accounts get in: open, through the waitlist, or not at all (closed)',
		}),
		analytics: publicAnalyticsConfigSchema.optional().meta({
			description:
				'Product analytics loaded after the visitor consents; absent when analytics is disabled',
		}),
		humanVerification: publicHumanVerificationConfigSchema.meta({
			description:
				'Bot protection the dashboard runs before it sends an email sign-in code',
		}),
		websiteUrl: z
			.string()
			.meta({ description: 'Public origin of the marketing website' }),
		legal: publicLegalConfigSchema,
		socialProviders: z.array(socialProviderSchema).meta({
			description: 'Social sign-in providers enabled on this deployment',
		}),
		settlement: publicSettlementConfigSchema,
		receiptsAvailable: z.boolean().meta({
			description:
				'Whether this deployment issues monthly receipts (its legal entity name, address and billing email are set)',
		}),
		windowsMachinesEnabled: z.boolean().meta({
			description:
				'Whether hosts can add Windows (beta) machines; when true the dashboard offers the Windows install command',
		}),
		passkeyRpId: z.string().meta({
			description:
				'WebAuthn relying party id of every passkey, including the ones that own wallets; passkey ceremonies must use it',
			example: 'snapflow.io',
		}),
	})
);

export type PublicConfigDto = z.input<typeof publicConfigSchema>;
