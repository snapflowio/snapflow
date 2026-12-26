/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type * as z from 'zod';
import type {
	edgeCapacityProfileSchema,
	edgePortInventorySchema,
	edgePublicAddressSchema,
	edgeTunnelAddressSchema,
} from '../dto/edge.dto';
import type { edgeCapacitySnapshotSchema } from '../dto/edge-heartbeat.dto';
import type {
	edgeHttpBasicCredentialSchema,
	edgeHttpRedirectSchema,
} from '../dto/edge-route-snapshot.dto';
import type { EdgeUsageCheckpointDto } from '../dto/edge-usage.dto';
import type { exposurePolicySchema } from '../dto/exposure-policy.dto';
import type {
	NETWORK_PROTOCOL,
	NetworkProtocol,
} from '../enums/network-protocol.enum';

export type EdgeTunnelAddress = z.output<typeof edgeTunnelAddressSchema>;

export type EdgePublicAddress = z.output<typeof edgePublicAddressSchema>;

export type EdgePortInventory = z.output<typeof edgePortInventorySchema>;

export type EdgeCapacityProfile = z.output<typeof edgeCapacityProfileSchema>;

export type EdgeCapacitySnapshot = z.output<typeof edgeCapacitySnapshotSchema>;

export type ExposurePolicy = z.output<typeof exposurePolicySchema>;

export type HttpExposurePolicy = Extract<
	ExposurePolicy,
	{ protocol: typeof NETWORK_PROTOCOL.HTTP }
>;

export type EdgeHttpRedirect = z.output<typeof edgeHttpRedirectSchema>;

export type EdgeHttpBasicCredential = z.output<
	typeof edgeHttpBasicCredentialSchema
>;

export interface ExposureDomainRoute {
	hostname: string;
	upstreamPathPrefix: string;
	noIndex: boolean;
	redirects: EdgeHttpRedirect[];
	basicAuth: EdgeHttpBasicCredential[];
	allowCookieDomain: boolean;
}

export interface DomainVerificationRecord {
	type: 'CNAME' | 'TXT';
	name: string;
	value: string;
}

export interface ManagedCustomHostname {
	id: string;
	hostnameStatus: string | null;
	certificateStatus: string | null;
	verificationRecords: DomainVerificationRecord[];
	errors: string[];
}

export type EdgeUsageCheckpointPayload = Pick<
	EdgeUsageCheckpointDto,
	'intervalStartedAt' | 'intervalEndedAt' | 'samples'
>;

export type PublicPortProtocol = Exclude<
	NetworkProtocol,
	typeof NETWORK_PROTOCOL.HTTP
>;

export type TcpOrUdpExposurePolicy = Extract<
	ExposurePolicy,
	{ protocol: PublicPortProtocol }
>;
