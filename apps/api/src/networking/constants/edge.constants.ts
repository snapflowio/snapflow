/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM } from '@snapflow/schemas/settings/constants/settings.constants';
import { SHA256_HEX_LENGTH } from '../../common/constants/digest.constants';
import { NETWORKING_LIMITS } from './networking.constants';

export const EDGE_IDENTITY = {
	keyIdPrefix: 'ed25519:',
	enrollmentProofDomain: 'snapflow.edge-enrollment',
	sessionProofDomain: 'snapflow.edge-session',
	enrollmentSecretBytes: 32,
	enrollmentDurationMilliseconds: 24 * 60 * 60 * 1_000,
	sessionDurationMilliseconds: 5 * 60 * 1_000,
	sessionReplacementGraceMilliseconds: 30 * 1_000,
	proofClockSkewMilliseconds: 5 * 60 * 1_000,
	minimumProofNonceBytes: 16,
	signatureBytes: 64,
	sessionTokenBytes: 32,
	base64UrlEd25519SignatureLength: 86,
	usageProofDomain: 'snapflow.edge-usage',
} as const;

const BASE64_URL_ALPHABET = '[A-Za-z0-9_-]';

export const BASE64_URL_PATTERN = new RegExp(`^${BASE64_URL_ALPHABET}+$`);

export const EDGE_SIGNATURE_PATTERN = new RegExp(
	`^${BASE64_URL_ALPHABET}{${EDGE_IDENTITY.base64UrlEd25519SignatureLength}}$`
);

export const EDGE_KEY_ID_PATTERN = new RegExp(
	`^${EDGE_IDENTITY.keyIdPrefix}[a-f0-9]{${SHA256_HEX_LENGTH}}$`
);

export const MAXIMUM_EDGE_IDENTITY_PUBLIC_KEY_LENGTH = 1_024;

export const EDGE_DEFAULTS = {
	tunnelPort: 8_443,
	capacityProfile: {
		tunnels: 1_000,
		httpRequests: 10_000,
		httpConnections: 1_000,
		httpStreams: 1_000,
		tcpConnections: 1_000,
		udpFlows: 1_000,
		bytesPerSecondIn: 1_000_000_000,
		bytesPerSecondOut: 1_000_000_000,
		packetsPerSecond: 1_000_000,
	},
} as const;

export const EDGE_SESSION_HEADER = {
	id: 'x-snapflow-edge-session-id',
	token: 'x-snapflow-edge-session-token',
} as const;

export const EDGE_USAGE_CHAIN_POSITION = {
	NEXT: 'next',
	EPOCH_CLOSED: 'epoch_closed',
	CONFLICT: 'conflict',
} as const;
export type EdgeUsageChainPosition =
	(typeof EDGE_USAGE_CHAIN_POSITION)[keyof typeof EDGE_USAGE_CHAIN_POSITION];

export const EDGE_REACHABILITY = {
	probeTimeoutMilliseconds: 3 * 1_000,
	maximumAgeMilliseconds: 10 * 60 * 1_000,
	batchSize: 100,
	httpsPort: 443,
} as const;

export const EDGE_CONTROL_LIMITS = {
	routeSnapshotLifetimeMilliseconds: EDGE_IDENTITY.sessionDurationMilliseconds,
	machineTunnelPlanLifetimeMilliseconds: 60 * 1_000,
	routeSnapshotRefreshIntervalMilliseconds: 30 * 1_000,
	controlSnapshotRefreshBatchSize: 100,
	routeSnapshotPublicationAttempts: 4,
	maximumRoutesPerSnapshot: 10_000,
	maximumBindingsPerSnapshot: 20_000,
	maximumHostnamesPerHttpRoute: 24,
	maximumMaintenanceRoutesPerOrganization: 1_000,
	maximumMaintenanceBytesPerOrganization: 256 * 1_024,
	maximumMaintenanceRoutesPerSnapshot: 20_000,
	maximumMaintenanceBytesPerSnapshot: 8 * 1_024 * 1_024,
	maximumTrustedProxyCidrs: EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM,
	defaultHttpTrafficWeight: 100,
	maximumHttpTrafficWeight: 100,
	maximumListenerStatusesPerHeartbeat: 10_000,
	maximumBindingAcknowledgementsPerHeartbeat: 20_000,
	maximumAccessSessionsPerHeartbeat: 10_000,
	maximumUsageSamplesPerCheckpoint: 10_000,
	maximumUsageIntervalMilliseconds: 10 * 60 * 1_000,
	maximumUsageLatenessMilliseconds: 24 * 60 * 60 * 1_000,
	maximumUsageClockSkewMilliseconds: 5 * 60 * 1_000,
} as const;

export const EDGE_CONTROLLER_PATH = 'edge';

export const EDGE_REPORT_ROUTE = {
	HEARTBEAT: 'heartbeat',
	USAGE_CHECKPOINTS: 'usage-checkpoints',
	REQUEST_METRICS: 'request-metrics',
} as const;

const EDGE_REPORT_JSON_BYTES = {
	envelope: 4_096,
	identifier: 40,
	bindingAcknowledgement: 288,
	listenerStatus: 160 + NETWORKING_LIMITS.maximumErrorLength,
} as const;

export const EDGE_REPORT_BODY_LIMIT =
	EDGE_REPORT_JSON_BYTES.envelope +
	EDGE_REPORT_JSON_BYTES.identifier *
		(EDGE_CONTROL_LIMITS.maximumAccessSessionsPerHeartbeat +
			EDGE_CONTROL_LIMITS.maximumRoutesPerSnapshot) +
	EDGE_REPORT_JSON_BYTES.bindingAcknowledgement *
		EDGE_CONTROL_LIMITS.maximumBindingAcknowledgementsPerHeartbeat +
	EDGE_REPORT_JSON_BYTES.listenerStatus *
		EDGE_CONTROL_LIMITS.maximumListenerStatusesPerHeartbeat;

export const EDGE_USAGE_COUNTER_PATTERN = /^(0|[1-9][0-9]{0,18})$/;

export const EDGE_USAGE_SEQUENCE_PATTERN = /^[1-9][0-9]{0,18}$/;

export const EDGE_USAGE_MAXIMUM_COUNTER = 9_223_372_036_854_775_807n;
