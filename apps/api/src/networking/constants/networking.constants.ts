/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';

export const NETWORK_WAKE_TOPIC = {
	EDGE_ROUTES: 'edge-routes',
	MACHINE_TUNNEL_PLAN: 'machine-tunnel-plan',
	EXPOSURE_ACTIVATION: 'exposure-activation',
} as const;

export const ORIGIN_HOSTNAME_PREFIX = 'origin-';
const MAXIMUM_DNS_LABEL_LENGTH = 63;

export const NETWORKING_LIMITS = {
	...NETWORKING_INPUT_LIMITS,
	maximumHostnameLength: 253,
	maximumTargetReferenceLength: 512,
	maximumVersionLength: 128,
	maximumErrorLength: 1_000,
	maximumIdentityKeyIdLength: 128,
	sha256HexLength: 64,
	routingKeyBytes:
		(MAXIMUM_DNS_LABEL_LENGTH - ORIGIN_HOSTNAME_PREFIX.length) / 2,
	maximumBindingRevision: 2_147_483_647,
	maximumExposuresPerSandbox: 64,
	maximumHttpPathLength: 2_048,
	maximumAllowedOrigins: 32,
	maximumRetries: 5,
	maximumTimeoutSeconds: 3_600,
	maximumHttpBodyBytes: 1_073_741_824,
	maximumConnectionOrFlowLimit: 1_000_000,
	maximumDatagramPayloadBytes: 32_768,
	maximumConnectionsPerSource: 10_000,
	maximumFlowsPerSource: 10_000,
	maximumPacketsPerSecondPerSource: 100_000,
} as const;

export const SSH_ACCESS_TOKEN_MAX_LENGTH = 128;

export const NETWORKING_RECONCILIATION = {
	pollIntervalMilliseconds: 5 * 1_000,
	claimDurationMilliseconds: 30 * 1_000,
	backendLeaseDurationMilliseconds: 5 * 60 * 1_000,
	bindingLeaseDurationMilliseconds: 5 * 60 * 1_000,
	edgeHeartbeatMaximumAgeMilliseconds: 45 * 1_000,
	drainDurationMilliseconds: 30 * 1_000,
	baseRetryDelayMilliseconds: 1_000,
	maximumRetryDelayMilliseconds: 5 * 60 * 1_000,
	claimBatchSize: 32,
} as const;

export const NETWORKING_THROTTLE = {
	cloudflareWebhook: { limit: 120, ttl: 60_000 },
	edgeEnrollment: { limit: 10, ttl: 60_000 },
	edgeSession: { limit: 20, ttl: 60_000 },
} as const;
