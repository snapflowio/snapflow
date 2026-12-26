/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { VALID_HOSTNAME_PATTERN } from '@snapflow/schemas/domain/constants/domain.constants';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import {
	int32,
	int64,
	nonnegativeInteger,
	positiveInteger,
} from '../../common/dto/fields/number.field';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import type { Edge } from '../entities/edge.entity';
import { edgeStatusSchema } from '../enums/edge-status.enum';
import { networkProtocolSchema } from '../enums/network-protocol.enum';
import { networkPort } from './fields/network-port.field';

const EDGE_EXAMPLES = {
	name: 'edge-us-east-1',
	host: 'edge-us-east.example.com',
	address: '203.0.113.10',
} as const;

const ENROLLMENT_SECRET_DESCRIPTION =
	'One-time secret returned only when it is issued';

const hostname = z
	.string()
	.max(NETWORKING_LIMITS.maximumHostnameLength)
	.regex(
		VALID_HOSTNAME_PATTERN,
		`Enter a hostname, such as ${EDGE_EXAMPLES.host}`
	)
	.meta({ example: EDGE_EXAMPLES.host });

const networkProtocols = z.array(networkProtocolSchema).nonempty();

const networkPortRangeSchema = contract(
	'NetworkPortRange',
	z.strictObject({ from: networkPort, to: networkPort })
);

export const edgeTunnelAddressSchema = contract(
	'EdgeTunnelAddress',
	z.strictObject({ host: hostname, port: networkPort })
);

export const edgePublicAddressSchema = contract(
	'EdgePublicAddress',
	z.strictObject({
		host: hostname,
		address: z
			.union([z.ipv4(), z.ipv6()])
			.meta({ example: EDGE_EXAMPLES.address }),
		protocols: networkProtocols,
	})
);

export const edgePortInventorySchema = contract(
	'EdgePortInventory',
	z.strictObject({
		tcp: z.array(networkPortRangeSchema),
		udp: z.array(networkPortRangeSchema),
	})
);

export const edgeCapacityProfileFields = z.strictObject({
	tunnels: int32.nonnegative(),
	httpRequests: int32.nonnegative(),
	httpConnections: int32.nonnegative(),
	httpStreams: int32.nonnegative(),
	tcpConnections: int32.nonnegative(),
	udpFlows: int32.nonnegative(),
	bytesPerSecondIn: int64.nonnegative(),
	bytesPerSecondOut: int64.nonnegative(),
	packetsPerSecond: int64.nonnegative(),
});

export const edgeCapacityProfileSchema = contract(
	'EdgeCapacityProfile',
	edgeCapacityProfileFields
);

export const createEdgeSchema = contract(
	'CreateEdge',
	z.strictObject({
		name: safeDisplayString
			.max(NETWORKING_LIMITS.maximumNameLength)
			.meta({ example: EDGE_EXAMPLES.name }),
		publicHost: hostname,
		tunnelAddress: edgeTunnelAddressSchema,
		publicAddresses: z.array(edgePublicAddressSchema).nonempty(),
		portInventory: edgePortInventorySchema,
		capacityProfile: edgeCapacityProfileSchema
			.optional()
			.meta({ description: 'Defaults to the standard Edge capacity profile' }),
		supportedProtocols: networkProtocols,
	})
);

export type CreateEdgeDto = z.output<typeof createEdgeSchema>;

const edgeFields = z.object({
	id: z.uuid(),
	name: z.string(),
	status: edgeStatusSchema,
	publicHost: z.string(),
	tunnelAddress: edgeTunnelAddressSchema,
	publicAddresses: z.array(edgePublicAddressSchema),
	portInventory: edgePortInventorySchema,
	capacityProfile: edgeCapacityProfileSchema,
	supportedProtocols: z.array(networkProtocolSchema),
	credentialGeneration: positiveInteger,
	sessionGeneration: nonnegativeInteger,
	sessionExpiresAt: z.iso.datetime().optional(),
	lastHeartbeatAt: z.iso.datetime().optional(),
	createdAt: z.iso.datetime(),
	updatedAt: z.iso.datetime(),
});

const enrollmentSecretShape = {
	enrollmentSecret: z
		.string()
		.meta({ description: ENROLLMENT_SECRET_DESCRIPTION }),
	enrollmentSecretExpiresAt: z.iso.datetime(),
};

export const edgeSchema = contract('Edge', edgeFields);

export type EdgeDto = z.input<typeof edgeSchema>;

export function toEdgeDto(edge: Edge): EdgeDto {
	return {
		id: edge.id,
		name: edge.name,
		status: edge.status,
		publicHost: edge.publicHost,
		tunnelAddress: edge.tunnelAddress,
		publicAddresses: edge.publicAddresses,
		portInventory: edge.portInventory,
		capacityProfile: edge.capacityProfile,
		supportedProtocols: edge.supportedProtocols,
		credentialGeneration: edge.credentialGeneration,
		sessionGeneration: edge.sessionGeneration,
		sessionExpiresAt: toIsoStringOrUndefined(edge.sessionExpiresAt),
		lastHeartbeatAt: toIsoStringOrUndefined(edge.lastHeartbeatAt),
		createdAt: edge.createdAt.toISOString(),
		updatedAt: edge.updatedAt.toISOString(),
	};
}

export const edgePageSchema = cursorPage('EdgePage', edgeSchema);

export type EdgePageDto = z.input<typeof edgePageSchema>;

export const createEdgeResponseSchema = contract(
	'CreateEdgeResponse',
	edgeFields.extend(enrollmentSecretShape)
);

export type CreateEdgeResponseDto = z.input<typeof createEdgeResponseSchema>;

export const edgeEnrollmentSecretSchema = contract(
	'EdgeEnrollmentSecret',
	z.object({ edgeId: z.uuid(), ...enrollmentSecretShape })
);

export type EdgeEnrollmentSecretDto = z.input<
	typeof edgeEnrollmentSecretSchema
>;

export const updateEdgeStatusSchema = contract(
	'UpdateEdgeStatus',
	z.strictObject({ status: edgeStatusSchema })
);

export type UpdateEdgeStatusDto = z.output<typeof updateEdgeStatusSchema>;
