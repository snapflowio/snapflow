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
import {
	int64,
	nonnegativeInteger,
} from '../../common/dto/fields/number.field';
import { sha256Hex } from '../../usage/schemas/machine-usage-envelope.schema';
import { EDGE_CONTROL_LIMITS } from '../constants/edge.constants';
import { exposureBackendStateSchema } from '../enums/exposure-backend-state.enum';
import { exposureVisibilitySchema } from '../enums/exposure-visibility.enum';
import { httpUpstreamProtocolSchema } from '../enums/http-upstream-protocol.enum';
import { NETWORK_PROTOCOL } from '../enums/network-protocol.enum';
import { proxyProtocolSchema } from '../enums/proxy-protocol.enum';
import { networkPort } from './fields/network-port.field';

const generation = z.int().positive();

const edgeMachineBindingSchema = contract(
	'EdgeMachineBindingDto',
	z.object({
		machineId: z.uuid(),
		machineSessionGeneration: generation,
		bindingId: z.uuid(),
		bindingRevision: generation,
		bindingDigest: sha256Hex,
		leaseExpiresAt: z.iso.datetime(),
	})
);

export type EdgeMachineBindingDto = z.input<typeof edgeMachineBindingSchema>;

const edgeRouteBaseFields = z.object({
	backendId: z.uuid(),
	state: exposureBackendStateSchema,
	machineId: z.uuid(),
	ownerId: z.uuid(),
	bindingId: z.uuid(),
	interactive: z.boolean(),
	assignmentGeneration: generation,
	exposureGeneration: generation,
	sandboxId: z.string(),
	exposureId: z.uuid(),
	exposureName: z.string(),
	publicHost: z.string(),
	targetHost: z.string(),
	targetPort: networkPort,
	leaseExpiresAt: z.iso.datetime(),
});

export type EdgeRouteBaseDto = z.input<typeof edgeRouteBaseFields>;

const edgeHttpRoutePolicySchema = contract(
	'EdgeHttpRoutePolicyDto',
	z.object({
		visibility: exposureVisibilitySchema,
		path: z.string(),
		stripPath: z.boolean(),
		forceHttps: z.boolean(),
		requireTrustedProxy: z.boolean(),
		maxBodyBytes: int64.nonnegative(),
		readTimeoutSeconds: nonnegativeInteger,
		sendTimeoutSeconds: nonnegativeInteger,
		retries: nonnegativeInteger,
		streaming: z.boolean(),
		upstreamProtocol: httpUpstreamProtocolSchema,
		allowedOrigins: z.array(z.string()),
		allowCredentials: z.boolean(),
		showBrowserWarning: z.boolean(),
		abuseCaseId: z.uuid().nullable().meta({
			description:
				'Abuse case that disabled this route; the edge serves a takedown page instead of the sandbox',
		}),
	})
);

const edgeHttpRouteSchema = contract(
	'EdgeHttpRouteDto',
	edgeRouteBaseFields.extend({
		protocol: z.literal(NETWORK_PROTOCOL.HTTP),
		trafficWeight: nonnegativeInteger.max(
			EDGE_CONTROL_LIMITS.maximumHttpTrafficWeight
		),
		hostnames: z.array(z.string()),
		policy: edgeHttpRoutePolicySchema,
	})
);

export type EdgeHttpRouteDto = z.input<typeof edgeHttpRouteSchema>;

const edgeTcpRoutePolicySchema = contract(
	'EdgeTcpRoutePolicyDto',
	z.object({
		proxyProtocol: proxyProtocolSchema,
		idleTimeoutSeconds: z.int().positive(),
		connectionLimit: z.int().positive(),
	})
);

const edgeTcpRouteSchema = contract(
	'EdgeTcpRouteDto',
	edgeRouteBaseFields.extend({
		protocol: z.literal(NETWORK_PROTOCOL.TCP),
		publicPort: networkPort,
		policy: edgeTcpRoutePolicySchema,
	})
);

export type EdgeTcpRouteDto = z.input<typeof edgeTcpRouteSchema>;

const edgeUdpRoutePolicySchema = contract(
	'EdgeUdpRoutePolicyDto',
	z.object({
		idleTimeoutSeconds: z.int().positive(),
		flowLimit: z.int().positive(),
		packetsPerSecond: z.int().positive(),
		maximumDatagramPayloadBytes: z.int().positive(),
	})
);

const edgeUdpRouteSchema = contract(
	'EdgeUdpRouteDto',
	edgeRouteBaseFields.extend({
		protocol: z.literal(NETWORK_PROTOCOL.UDP),
		publicPort: networkPort,
		policy: edgeUdpRoutePolicySchema,
	})
);

export type EdgeUdpRouteDto = z.input<typeof edgeUdpRouteSchema>;

export const edgeRouteSnapshotSchema = contract(
	'EdgeRouteSnapshotDto',
	z.object({
		edgeId: z.uuid(),
		edgeSessionGeneration: generation,
		version: z
			.string()
			.meta({ description: 'Monotonic Edge route-table version' }),
		digest: sha256Hex,
		generatedAt: z.iso.datetime(),
		expiresAt: z.iso.datetime(),
		trustedHttpProxyCidrs: z.array(z.string()),
		machineBindings: z.array(edgeMachineBindingSchema),
		httpRoutes: z.array(edgeHttpRouteSchema),
		tcpRoutes: z.array(edgeTcpRouteSchema),
		udpRoutes: z.array(edgeUdpRouteSchema),
	})
);

export type EdgeRouteSnapshotDto = z.input<typeof edgeRouteSnapshotSchema>;
