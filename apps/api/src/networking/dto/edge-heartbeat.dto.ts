/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { uniqueItems } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	int64,
	nonnegativeInteger,
	positiveInteger,
	ratio,
} from '../../common/dto/fields/number.field';
import {
	sha256Hex,
	unsignedIntegerString,
} from '../../usage/schemas/machine-usage-envelope.schema';
import { EDGE_CONTROL_LIMITS } from '../constants/edge.constants';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import { edgeStatusSchema } from '../enums/edge-status.enum';
import { networkProtocolSchema } from '../enums/network-protocol.enum';
import {
	edgeCapacityProfileFields,
	edgeCapacityProfileSchema,
} from './edge.dto';
import { networkPort } from './fields/network-port.field';

export const edgeCapacitySnapshotSchema = contract(
	'EdgeCapacitySnapshot',
	edgeCapacityProfileFields.extend({
		placementEligible: z.boolean(),
		routeCount: nonnegativeInteger,
		tunnelHeadroom: nonnegativeInteger,
		httpRequestHeadroom: nonnegativeInteger,
		httpConnectionHeadroom: nonnegativeInteger,
		httpStreamHeadroom: nonnegativeInteger,
		tcpConnectionHeadroom: nonnegativeInteger,
		udpFlowHeadroom: nonnegativeInteger,
		cpuUtilization: ratio,
		memoryUtilization: ratio,
		packetDrops: int64.nonnegative(),
		admissionRateRejections: unsignedIntegerString,
		admissionCapacityRejections: unsignedIntegerString,
		admissionDrainRejections: unsignedIntegerString,
		sourceAdmissionEntries: nonnegativeInteger,
		sourceAdmissionEvictions: unsignedIntegerString,
		datagramsDelivered: unsignedIntegerString,
		datagramsDropped: unsignedIntegerString,
		datagramsFailed: unsignedIntegerString,
	})
);

const edgeBindingAcknowledgementSchema = contract(
	'EdgeBindingAcknowledgement',
	z.strictObject({
		machineId: z.uuid(),
		bindingId: z.uuid(),
		connectionId: z.uuid(),
		bindingRevision: positiveInteger,
		bindingDigest: sha256Hex,
	})
);

export type EdgeBindingAcknowledgementDto = z.output<
	typeof edgeBindingAcknowledgementSchema
>;

const edgeRouteListenerStatusSchema = contract(
	'EdgeRouteListenerStatus',
	z.strictObject({
		backendId: z.uuid(),
		protocol: networkProtocolSchema,
		publicPort: networkPort,
		listening: z.boolean(),
		failureReason: z
			.string()
			.max(NETWORKING_LIMITS.maximumErrorLength)
			.optional(),
	})
);

export type EdgeRouteListenerStatusDto = z.output<
	typeof edgeRouteListenerStatusSchema
>;

const edgeVersion = z.string().max(NETWORKING_LIMITS.maximumVersionLength);

export const edgeHeartbeatSchema = contract(
	'EdgeHeartbeat',
	z.strictObject({
		startedAt: offsetDateTime,
		version: edgeVersion,
		routeTableVersion: edgeVersion,
		capacity: edgeCapacitySnapshotSchema,
		activeAccessSessionIds: z
			.array(z.uuid())
			.max(EDGE_CONTROL_LIMITS.maximumAccessSessionsPerHeartbeat)
			.check(uniqueItems)
			.optional(),
		bindingAcknowledgements: z
			.array(edgeBindingAcknowledgementSchema)
			.max(EDGE_CONTROL_LIMITS.maximumBindingAcknowledgementsPerHeartbeat)
			.optional(),
		drainedBackendIds: z
			.array(z.uuid())
			.max(EDGE_CONTROL_LIMITS.maximumRoutesPerSnapshot)
			.check(uniqueItems)
			.optional(),
		routeListeners: z
			.array(edgeRouteListenerStatusSchema)
			.max(EDGE_CONTROL_LIMITS.maximumListenerStatusesPerHeartbeat),
	})
);

export type EdgeHeartbeatDto = z.output<typeof edgeHeartbeatSchema>;

const edgeAccessSessionSchema = contract(
	'EdgeAccessSession',
	z.object({ sessionId: z.uuid(), expiresAt: z.iso.datetime() })
);

export type EdgeAccessSessionDto = z.input<typeof edgeAccessSessionSchema>;

export const edgeHeartbeatResponseSchema = contract(
	'EdgeHeartbeatResponse',
	z.object({
		edgeId: z.uuid(),
		status: edgeStatusSchema,
		capacityProfile: edgeCapacityProfileSchema,
		routeTableVersion: z.string(),
		accessSessions: z.array(edgeAccessSessionSchema),
		revokedAccessSessionIds: z.array(z.string()),
	})
);

export type EdgeHeartbeatResponseDto = z.input<
	typeof edgeHeartbeatResponseSchema
>;
