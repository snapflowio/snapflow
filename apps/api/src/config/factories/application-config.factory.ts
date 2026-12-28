/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import type { LegalContact, LegalEntity } from '@snapflow/legal';
import type { Address } from 'viem';
import { BUILD_PROVENANCE } from '../constants/build-provenance.constants';
import { SETTLEMENT_CHAIN_ID } from '../constants/settlement-chain.constants';
import type { LogLevel } from '../environment/namespaces/observability.environment';
import type { ConfigurationInput } from '../types/configuration-input.types';
import { clientCredentials } from '../utils/client-credentials.util';
import { httpServerTimeouts } from '../utils/http-server-timeouts.util';
import { passkeyRpId } from '../utils/passkey-rp-id.util';
import { createTrustedWebOrigins } from '../utils/trusted-web-origins.util';

const SECURE_ORIGIN_PREFIX = 'https://';

function ethUsdPriceSource(
	feedAddress: Address | undefined,
	fixedPriceUsd: number | undefined
) {
	if (feedAddress !== undefined) {
		return { feedAddress, fixedPriceUsd: null };
	}
	if (fixedPriceUsd !== undefined) {
		return { feedAddress: null, fixedPriceUsd };
	}
	throw new Error(
		'Set SETTLEMENT_ETH_USD_FEED_ADDRESS, or SETTLEMENT_ETH_USD_PRICE in development, so relay fees can be priced'
	);
}

function confirmationSeconds(
	confirmation: number,
	largeDepositConfirmation: number
) {
	if (largeDepositConfirmation < confirmation) {
		throw new Error(
			'SETTLEMENT_LARGE_DEPOSIT_CONFIRMATION_SECONDS must be at least SETTLEMENT_CONFIRMATION_SECONDS'
		);
	}
	return {
		confirmationSeconds: confirmation,
		largeDepositConfirmationSeconds: largeDepositConfirmation,
	};
}

function nameScores(review: number, strong: number) {
	if (strong < review) {
		throw new Error(
			'SANCTIONS_NAME_STRONG_SCORE must be at least SANCTIONS_NAME_REVIEW_SCORE'
		);
	}
	return { review, strong };
}

const DASHBOARD_PATH = '/dashboard';
const OAUTH_ENVIRONMENT_PREFIX = {
	GOOGLE: 'GOOGLE',
	GITHUB: 'GITHUB',
} as const;
const REQUEST_LOG_LEVELS: ReadonlySet<LogLevel> = new Set(['trace', 'debug']);

function productAnalytics(
	projectKey: string | undefined,
	host: string | undefined
): { projectKey: string; host: string } | undefined {
	if (projectKey === undefined && host === undefined) {
		return undefined;
	}
	if (!projectKey || !host) {
		throw new Error(
			'POSTHOG_PROJECT_KEY and POSTHOG_HOST must be set together'
		);
	}
	return { projectKey, host };
}

const LEGAL_REPRESENTATIVE_PREFIX = {
	EU: 'LEGAL_EU_REPRESENTATIVE',
	UK: 'LEGAL_UK_REPRESENTATIVE',
} as const;

function legalRepresentative(
	prefix: string,
	name: string | undefined,
	address: string | undefined,
	email: string | undefined
): LegalContact {
	const values = [name, address, email];
	if (
		values.some((value) => value === undefined) &&
		values.some((value) => value !== undefined)
	) {
		throw new Error(
			`${prefix}_NAME, ${prefix}_ADDRESS and ${prefix}_EMAIL must be set together`
		);
	}
	return { name: name ?? null, address: address ?? null, email: email ?? null };
}

function legalEntity(values: ConfigurationInput['values']): LegalEntity {
	return {
		name: values.LEGAL_ENTITY_NAME ?? null,
		form: values.LEGAL_ENTITY_FORM ?? null,
		state: values.LEGAL_ENTITY_STATE ?? null,
		address: values.LEGAL_ENTITY_ADDRESS ?? null,
		email: values.LEGAL_ENTITY_EMAIL ?? null,
		billingEmail: values.LEGAL_ENTITY_BILLING_EMAIL ?? null,
		phone: values.LEGAL_ENTITY_PHONE ?? null,
		registration: values.LEGAL_ENTITY_REGISTRATION ?? null,
		vatId: values.LEGAL_ENTITY_VAT_ID ?? null,
		ukVatId: values.LEGAL_ENTITY_UK_VAT_ID ?? null,
		euRepresentative: legalRepresentative(
			LEGAL_REPRESENTATIVE_PREFIX.EU,
			values.LEGAL_EU_REPRESENTATIVE_NAME,
			values.LEGAL_EU_REPRESENTATIVE_ADDRESS,
			values.LEGAL_EU_REPRESENTATIVE_EMAIL
		),
		ukRepresentative: legalRepresentative(
			LEGAL_REPRESENTATIVE_PREFIX.UK,
			values.LEGAL_UK_REPRESENTATIVE_NAME,
			values.LEGAL_UK_REPRESENTATIVE_ADDRESS,
			values.LEGAL_UK_REPRESENTATIVE_EMAIL
		),
		dmcaAgent: {
			name: values.LEGAL_DMCA_AGENT_NAME ?? null,
			address: values.LEGAL_DMCA_AGENT_ADDRESS ?? null,
			email: values.LEGAL_DMCA_AGENT_EMAIL ?? null,
		},
		rpcProvider: values.LEGAL_SUBPROCESSOR_RPC_PROVIDER ?? null,
	};
}

function receiptIssuer({
	name,
	address,
	billingEmail,
	vatId,
	ukVatId,
}: LegalEntity) {
	if (!name || !address || !billingEmail) return null;
	return { name, address, email: billingEmail, taxId: vatId, ukTaxId: ukVatId };
}

export function createApplicationConfig({
	values,
	profile,
}: ConfigurationInput) {
	const apiUrl = values.API_URL;
	const websiteUrl = values.WEBSITE_URL;
	const adminUrl = values.ADMIN_URL;
	if (
		profile.hosted &&
		![apiUrl, websiteUrl, adminUrl].every((url) =>
			url?.startsWith(SECURE_ORIGIN_PREFIX)
		)
	) {
		throw new Error(
			`API_URL, WEBSITE_URL and ADMIN_URL must use HTTPS in ${profile.name}`
		);
	}
	if (
		profile.hosted &&
		values.SETTLEMENT_CHAIN_ID === SETTLEMENT_CHAIN_ID.LOCAL
	) {
		throw new Error(
			`SETTLEMENT_CHAIN_ID must not be the local chain in ${profile.name}`
		);
	}
	const authBaseUrl = apiUrl ?? `http://localhost:${values.PORT}`;
	const dashboardUrl = adminUrl ? `${adminUrl}${DASHBOARD_PATH}` : undefined;
	const developerOrigins = !profile.hosted;
	const entity = legalEntity(values);
	const trustedBrowserOrigins = createTrustedWebOrigins(
		[websiteUrl, dashboardUrl, adminUrl],
		developerOrigins
	);
	return {
		deployment: profile,
		version: BUILD_PROVENANCE.version,
		port: values.PORT,
		shutdownGraceSeconds: values.SHUTDOWN_GRACE_SECONDS,
		httpTimeouts: httpServerTimeouts(
			values.HTTP_KEEP_ALIVE_TIMEOUT_MS,
			values.HTTP_HEADERS_TIMEOUT_MS
		),
		apiUrl,
		authBaseUrl,
		websiteUrl,
		adminUrl,
		dashboardUrl,
		trustedBrowserOrigins,
		trustedWebOrigins: createTrustedWebOrigins(
			[websiteUrl, dashboardUrl, adminUrl, authBaseUrl],
			developerOrigins
		),
		analytics: productAnalytics(
			values.POSTHOG_PROJECT_KEY,
			values.POSTHOG_HOST
		),
		betterAuthSecrets: values.BETTER_AUTH_SECRETS,
		abuse: { webRiskApiKey: values.GOOGLE_WEB_RISK_API_KEY },
		humanVerification: {
			siteKey: values.TURNSTILE_SITE_KEY,
			secretKey: values.TURNSTILE_SECRET_KEY,
		},
		passkeyRpId: websiteUrl ? passkeyRpId(websiteUrl) : undefined,
		trustedProxyHops: values.SNAPFLOW_TRUSTED_PROXY_HOPS,
		development: {
			edgeEnrollmentSecret: values.SNAPFLOW_DEVELOPMENT_EDGE_ENROLLMENT_SECRET,
			machineEnrollmentSecret:
				values.SNAPFLOW_DEVELOPMENT_MACHINE_ENROLLMENT_SECRET,
			administratorEmail: values.SNAPFLOW_DEVELOPMENT_ADMIN_EMAIL,
		},
		socialSignIn: {
			google: clientCredentials(
				OAUTH_ENVIRONMENT_PREFIX.GOOGLE,
				values.GOOGLE_CLIENT_ID,
				values.GOOGLE_CLIENT_SECRET
			),
			github: clientCredentials(
				OAUTH_ENVIRONMENT_PREFIX.GITHUB,
				values.GITHUB_CLIENT_ID,
				values.GITHUB_CLIENT_SECRET
			),
		},
		settlement: {
			chainId: values.SETTLEMENT_CHAIN_ID,
			rpcUrls: [
				values.SETTLEMENT_RPC_URL,
				values.SETTLEMENT_RPC_FALLBACK_URL,
			].filter((url) => url !== undefined),
			escrowAddress: values.SETTLEMENT_ESCROW_ADDRESS,
			depositRouterAddress: values.SETTLEMENT_DEPOSIT_ROUTER_ADDRESS,
			escrowDeploymentBlock: values.SETTLEMENT_ESCROW_DEPLOYMENT_BLOCK,
			supplierPayoutsAddress: values.SETTLEMENT_SUPPLIER_PAYOUTS_ADDRESS,
			supplierPayoutsDeploymentBlock:
				values.SETTLEMENT_SUPPLIER_PAYOUTS_DEPLOYMENT_BLOCK,
			logBlockRange: values.SETTLEMENT_LOG_BLOCK_RANGE,
			indexerRangesPerRun: values.SETTLEMENT_INDEXER_RANGES_PER_RUN,
			...confirmationSeconds(
				values.SETTLEMENT_CONFIRMATION_SECONDS,
				values.SETTLEMENT_LARGE_DEPOSIT_CONFIRMATION_SECONDS
			),
			usdcAddress: values.SETTLEMENT_USDC_ADDRESS,
			relayerAddress: values.SETTLEMENT_RELAYER_ADDRESS,
			relayerPrivateKey: values.SETTLEMENT_RELAYER_PRIVATE_KEY,
			posterPrivateKey: values.SETTLEMENT_POSTER_PRIVATE_KEY,
			hostAutoWithdrawIntervalSeconds:
				values.HOST_AUTO_WITHDRAW_INTERVAL_SECONDS,
			unsignedUsageWriteOffDays: values.UNSIGNED_USAGE_WRITE_OFF_DAYS,
			alertmanagerUrl: values.SETTLEMENT_ALERTMANAGER_URL ?? null,
			ethUsdPrice: ethUsdPriceSource(
				values.SETTLEMENT_ETH_USD_FEED_ADDRESS,
				values.SETTLEMENT_ETH_USD_PRICE
			),
			walletConnectProjectId: values.WALLETCONNECT_PROJECT_ID ?? null,
		},
		sanctions: {
			sanctionedCountries: values.SANCTIONED_COUNTRIES,
			sanctionedSubdivisions: values.SANCTIONED_SUBDIVISIONS,
			gpuRestrictedCustomerCountries: values.GPU_RESTRICTED_CUSTOMER_COUNTRIES,
			listUrls: {
				ofacSdn: values.SANCTIONS_OFAC_SDN_URL,
				ofacConsolidated: values.SANCTIONS_OFAC_CONSOLIDATED_URL,
				eu: values.SANCTIONS_EU_URL,
				uk: values.SANCTIONS_UK_URL,
				un: values.SANCTIONS_UN_URL,
			},
			euToken: values.SANCTIONS_EU_TOKEN ?? null,
			nameScores: nameScores(
				values.SANCTIONS_NAME_REVIEW_SCORE,
				values.SANCTIONS_NAME_STRONG_SCORE
			),
			fullRescreenIntervalSeconds:
				values.SANCTIONS_FULL_RESCREEN_INTERVAL_SECONDS,
			reviewHours: values.SANCTIONS_REVIEW_HOURS,
			appealRetentionDays: values.SANCTIONS_APPEAL_RETENTION_DAYS,
			recordRetentionDays: values.SANCTIONS_RECORD_RETENTION_DAYS,
			blockedPropertySafe: values.BLOCKED_PROPERTY_SAFE ?? null,
		},
		legalEntity: entity,
		tax: {
			tinTransitKey: values.TAX_TIN_TRANSIT_KEY,
			tinFingerprintTransitKey: values.TAX_TIN_FINGERPRINT_TRANSIT_KEY,
			payerTin: values.TAX_PAYER_TIN ?? null,
		},
		receipts: { issuer: receiptIssuer(entity) },
		audit: { consoleLogEnabled: profile.developerConsole },
		log: {
			level: values.LOG_LEVEL,
			requests: { enabled: REQUEST_LOG_LEVELS.has(values.LOG_LEVEL) },
			pretty: profile.developerConsole,
		},
	};
}
