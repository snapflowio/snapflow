/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM } from '@snapflow/schemas/settings/constants/settings.constants';
import type { ConfigurationInput } from '../types/configuration-input.types';
import { parseIpNetwork } from '../utils/ip-network.util';
import { assertSeparateSandboxSite } from '../utils/sandbox-site.util';

const SECURE_PROTOCOL = 'https:';
const LOOPBACK_TOP_LEVEL_DOMAIN = 'localhost';
const DIGEST_PINNED_IMAGE_PATTERN = /@sha256:[0-9a-f]{64}$/;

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
	let edgePublicOrigin: string | undefined;
	if (platformDomain) {
		const origin = new URL(`${SECURE_PROTOCOL}//${platformDomain}`);
		if (values.SNAPFLOW_EDGE_HTTPS_PORT !== undefined) {
			origin.port = String(values.SNAPFLOW_EDGE_HTTPS_PORT);
		}
		edgePublicOrigin = origin.origin;
	}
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
	return {
		machines: {
			guestRegistryUrl,
			serialConsoleEnabled: values.SNAPFLOW_MACHINE_SERIAL_CONSOLE_ENABLED,
			spotCheckOrganizationId:
				values.SNAPFLOW_SPOT_CHECK_ORGANIZATION_ID ?? null,
		},
		networking: {
			edgePublicOrigin,
			edgeTrustedHttpProxyCidrs: distinctNetworks(
				values.SNAPFLOW_EDGE_TRUSTED_HTTP_PROXY_CIDRS
			),
			edgeGuestOrigin: values.SNAPFLOW_EDGE_GUEST_ORIGIN,
			edgeHttpsPort: values.SNAPFLOW_EDGE_HTTPS_PORT,
			edgePublicIpv4: values.SNAPFLOW_EDGE_PUBLIC_IPV4,
			platformDomain,
			reservedPublicPorts: {
				tcp: values.NETWORKING_RESERVED_TCP_PORTS,
				udp: values.NETWORKING_RESERVED_UDP_PORTS,
			},
		},
		sandboxes: {
			defaultImage: defaultSandboxImage,
		},
		templates: {
			imageRepository: values.TEMPLATE_IMAGE_REPOSITORY,
		},
		webhooks: {
			allowHttp: values.SNAPFLOW_WEBHOOK_ALLOW_HTTP,
			allowedCidrs: values.SNAPFLOW_WEBHOOK_ALLOWED_CIDRS,
			timeoutMilliseconds: values.SNAPFLOW_WEBHOOK_TIMEOUT_MS,
			disableAfterDays: values.SNAPFLOW_WEBHOOK_DISABLE_AFTER_DAYS,
			retentionDays: values.SNAPFLOW_WEBHOOK_RETENTION_DAYS,
		},
	};
}
