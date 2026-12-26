/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MINUTES_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM } from '@snapflow/schemas/settings/constants/settings.constants';
import { MACHINE_EVACUATION_STALL_WINDOWS_PER_CAP } from '../constants/machine-evacuation.constants';
import type { ConfigurationInput } from '../types/configuration-input.types';
import { clientCredentials } from '../utils/client-credentials.util';
import { parseIpNetwork } from '../utils/ip-network.util';
import { assertSeparateSandboxSite } from '../utils/sandbox-site.util';
import { spotCheckSettings } from '../utils/spot-check.util';

const SECURE_PROTOCOL = 'https:';
const LOOPBACK_TOP_LEVEL_DOMAIN = 'localhost';
const DIGEST_PINNED_IMAGE_PATTERN = /@sha256:[0-9a-f]{64}$/;
const HMRC_ENVIRONMENT_PREFIX = 'HMRC';

function isLoopbackDomain(domain: string): boolean {
	return (
		domain === LOOPBACK_TOP_LEVEL_DOMAIN ||
		domain.endsWith(`.${LOOPBACK_TOP_LEVEL_DOMAIN}`)
	);
}

function distinctNetworks(values: readonly string[]): string[] {
	if (values.length > EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM) {
		throw new Error(
			`SNAPFLOW_EDGE_TRUSTED_HTTP_PROXY_CIDRS lists more than ${EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM} networks`
		);
	}
	const networks = new Set<string>();
	for (const value of values) {
		const network = parseIpNetwork(value);
		if (networks.has(network)) {
			throw new Error(
				`SNAPFLOW_EDGE_TRUSTED_HTTP_PROXY_CIDRS lists ${value} twice`
			);
		}
		networks.add(network);
	}
	return [...values];
}

export function createRuntimeConfig({ values, profile }: ConfigurationInput) {
	const defaultSandboxImage = values.DEFAULT_SANDBOX_IMAGE ?? null;
	if (
		profile.hosted &&
		defaultSandboxImage !== null &&
		!DIGEST_PINNED_IMAGE_PATTERN.test(defaultSandboxImage)
	) {
		throw new Error(
			`DEFAULT_SANDBOX_IMAGE must be pinned by digest in ${profile.name}`
		);
	}
	const platformDomain = values.SNAPFLOW_PLATFORM_DOMAIN;
	if (profile.hosted && platformDomain) {
		if (isLoopbackDomain(platformDomain)) {
			throw new Error(
				`SNAPFLOW_PLATFORM_DOMAIN must be a public domain in ${profile.name}`
			);
		}
		assertSeparateSandboxSite(platformDomain, {
			API_URL: values.API_URL,
			ADMIN_URL: values.ADMIN_URL,
			WEBSITE_URL: values.WEBSITE_URL,
		});
	}
	const edgePublicOrigin = platformDomain
		? new URL(`${SECURE_PROTOCOL}//${platformDomain}`).origin
		: undefined;
	const guestRegistryUrl = values.SNAPFLOW_MACHINE_GUEST_REGISTRY_URL ?? null;
	if (
		profile.hosted &&
		guestRegistryUrl !== null &&
		new URL(guestRegistryUrl).protocol !== SECURE_PROTOCOL
	) {
		throw new Error(
			`SNAPFLOW_MACHINE_GUEST_REGISTRY_URL must use HTTPS in ${profile.name}`
		);
	}
	if (
		values.SNAPFLOW_MACHINE_EVACUATION_STALL_MINUTES *
			MACHINE_EVACUATION_STALL_WINDOWS_PER_CAP >
		values.SNAPFLOW_MACHINE_EVACUATION_MAX_HOURS * MINUTES_PER_HOUR
	) {
		throw new Error(
			`SNAPFLOW_MACHINE_EVACUATION_STALL_MINUTES must fit ${MACHINE_EVACUATION_STALL_WINDOWS_PER_CAP} times into SNAPFLOW_MACHINE_EVACUATION_MAX_HOURS`
		);
	}
	return {
		machines: {
			guestRegistryUrl,
			serialConsoleEnabled: values.SNAPFLOW_MACHINE_SERIAL_CONSOLE_ENABLED,
			windowsEnabled: values.SNAPFLOW_MACHINE_WINDOWS_ENABLED,
			evacuationStallMinutes: values.SNAPFLOW_MACHINE_EVACUATION_STALL_MINUTES,
			evacuationMaxHours: values.SNAPFLOW_MACHINE_EVACUATION_MAX_HOURS,
			spotCheck: spotCheckSettings(
				values.SNAPFLOW_SPOT_CHECK_ORGANIZATION_ID,
				values.SNAPFLOW_SPOT_CHECK_MONTHLY_BUDGET_CENTS,
				values.SNAPFLOW_SPOT_CHECK_TOLERANCE_BASIS_POINTS
			),
		},
		networking: {
			edgePublicOrigin,
			edgeTrustedHttpProxyCidrs: distinctNetworks(
				values.SNAPFLOW_EDGE_TRUSTED_HTTP_PROXY_CIDRS
			),
			edgeGuestOrigin: values.SNAPFLOW_EDGE_GUEST_ORIGIN,
			platformDomain,
			reservedPublicPorts: {
				tcp: values.NETWORKING_RESERVED_TCP_PORTS,
				udp: values.NETWORKING_RESERVED_UDP_PORTS,
			},
		},
		sandboxes: {
			defaultImage: defaultSandboxImage,
		},
		billing: {
			defaultOrganizationMonthlyBudgetUsd:
				values.DEFAULT_ORGANIZATION_MONTHLY_BUDGET_USD,
		},
		consumer: {
			vatIdCheck: {
				viesApiUrl: values.VIES_API_URL,
				hmrcApiUrl: values.HMRC_API_URL,
				hmrcCredentials:
					clientCredentials(
						HMRC_ENVIRONMENT_PREFIX,
						values.HMRC_CLIENT_ID,
						values.HMRC_CLIENT_SECRET
					) ?? null,
				requestTimeoutMilliseconds: values.VAT_ID_CHECK_TIMEOUT_MS,
			},
			autoTopUpTurnOffLinkDays: values.AUTO_TOP_UP_TURN_OFF_LINK_DAYS,
			contractTerminationLinkHours: values.CONTRACT_TERMINATION_LINK_HOURS,
			contractTerminationExportDays: values.CONTRACT_TERMINATION_EXPORT_DAYS,
			accountDeletionForfeitMaxUsd: values.ACCOUNT_DELETION_FORFEIT_MAX_USD,
			accountDeletionRequestDays: values.ACCOUNT_DELETION_REQUEST_DAYS,
		},
		egress: {
			newMinimumAgeDays: values.EGRESS_NEW_MIN_AGE_DAYS,
			newMinimumChargedUsd: values.EGRESS_NEW_MIN_CHARGED_USD,
			overQuotaMbps: values.EGRESS_OVER_QUOTA_MBPS,
			new: {
				mbps: values.EGRESS_NEW_MBPS,
				monthlyGib: values.EGRESS_NEW_MONTHLY_GIB,
			},
			trusted: {
				mbps: values.EGRESS_TRUSTED_MBPS,
				monthlyGib: values.EGRESS_TRUSTED_MONTHLY_GIB,
			},
		},
		webhooks: {
			allowHttp: values.SNAPFLOW_WEBHOOK_ALLOW_HTTP,
			allowedCidrs: values.SNAPFLOW_WEBHOOK_ALLOWED_CIDRS,
			timeoutMilliseconds: values.SNAPFLOW_WEBHOOK_TIMEOUT_MS,
			disableAfterDays: values.SNAPFLOW_WEBHOOK_DISABLE_AFTER_DAYS,
			retentionDays: values.SNAPFLOW_WEBHOOK_RETENTION_DAYS,
		},
		logs: {
			retentionDays: values.LOG_RETENTION_DAYS,
		},
		metrics: {
			retentionHours: values.METRIC_RETENTION_HOURS,
		},
		retention: {
			expiredInvitationDays: values.EXPIRED_INVITATION_RETENTION_DAYS,
			pendingUserDays: values.PENDING_USER_RETENTION_DAYS,
			rejectedUserDays: values.REJECTED_USER_RETENTION_DAYS,
			machinePublicAddressDays: values.MACHINE_PUBLIC_ADDRESS_RETENTION_DAYS,
			deletedOrganizationDays: values.DELETED_ORGANIZATION_RETENTION_DAYS,
			ipTruncationDays: values.IP_TRUNCATION_DAYS,
			auditLogDays: values.AUDIT_LOG_RETENTION_DAYS,
			abuseCaseDays: values.ABUSE_CASE_RETENTION_DAYS,
			workloadConnectionRecordDays:
				values.WORKLOAD_CONNECTION_RECORD_RETENTION_DAYS,
			financialRecordDays: values.FINANCIAL_RECORD_RETENTION_DAYS,
			legalAcceptanceDays: values.LEGAL_ACCEPTANCE_RETENTION_DAYS,
		},
	};
}
