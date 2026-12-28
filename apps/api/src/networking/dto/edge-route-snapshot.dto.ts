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
	positiveInteger,
} from '../../common/dto/fields/number.field';
import { sha256Hex } from '../../usage/schemas/machine-usage-envelope.schema';
import { EDGE_CONTROL_LIMITS } from '../constants/edge.constants';
import { exposureBackendStateSchema } from '../enums/exposure-backend-state.enum';
import { exposureVisibilitySchema } from '../enums/exposure-visibility.enum';
import { httpUpstreamProtocolSchema } from '../enums/http-upstream-protocol.enum';
import { NETWORK_PROTOCOL } from '../enums/network-protocol.enum';
import { proxyProtocolSchema } from '../enums/proxy-protocol.enum';
import { networkPort } from './fields/network-port.field';

const generation = positiveInteger;

const edgeMachineBindingSchema = contract(
	'EdgeMachineBinding',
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
	workloadId: z.uuid(),
	serviceId: z.uuid().nullable().meta({
		description:
			'Service that owns the exposure, stable across its deployments; null for sandbox exposures',
	}),
	exposureId: z.uuid(),
	exposureName: z.string(),
	publicHost: z.string(),
	targetHost: z.string(),
	targetPort: networkPort,
	leaseExpiresAt: z.iso.datetime(),
});

export type EdgeRouteBaseDto = z.input<typeof edgeRouteBaseFields>;

export const edgeHttpRedirectSchema = contract(
	'EdgeHttpRedirect',
	z.object({
		regex: z.string().meta({
			description: 'RE2 pattern matched against the full request URL',
		}),
		replacement: z.string().meta({
			description: 'Redirect target; $1, $2 and so on expand capture groups',
		}),
		permanent: z.boolean(),
	})
);

export const edgeHttpBasicCredentialSchema = contract(
	'EdgeHttpBasicCredential',
	z.object({
		username: z.string(),
		passwordHash: z.string().meta({ description: 'bcrypt hash' }),
	})
);

const edgeHttpRoutePolicySchema = contract(
	'EdgeHttpRoutePolicy',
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
				'Abuse case that disabled this route; the edge serves a takedown page instead of the workload',
		}),
		upstreamPathPrefix: z.string().meta({
			description:
				'Prefix the edge adds to the upstream path after stripping; empty for none',
		}),
		noIndex: z.boolean().meta({
			description: 'Add X-Robots-Tag: noindex to every response',
		}),
		redirects: z.array(edgeHttpRedirectSchema).meta({
			description: 'Evaluated in order before a backend is selected',
		}),
		basicAuth: z.array(edgeHttpBasicCredentialSchema).meta({
			description: 'Users allowed through HTTP basic auth; empty disables it',
		}),
		allowCookieDomain: z.boolean().meta({
			description:
				'Keep the Domain attribute of response cookies; set for hostnames on a domain the customer owns',
		}),
	})
);

const edgeHttpRouteSchema = contract(
	'EdgeHttpRoute',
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
	'EdgeTcpRoutePolicy',
	z.object({
		proxyProtocol: proxyProtocolSchema,
		idleTimeoutSeconds: positiveInteger,
		connectionLimit: positiveInteger,
		connectionsPerSource: positiveInteger,
	})
);

const edgeTcpRouteSchema = contract(
	'EdgeTcpRoute',
	edgeRouteBaseFields.extend({
		protocol: z.literal(NETWORK_PROTOCOL.TCP),
		publicPort: networkPort,
		policy: edgeTcpRoutePolicySchema,
	})
);

export type EdgeTcpRouteDto = z.input<typeof edgeTcpRouteSchema>;

const edgeUdpRoutePolicySchema = contract(
	'EdgeUdpRoutePolicy',
	z.object({
		idleTimeoutSeconds: positiveInteger,
		flowLimit: positiveInteger,
		packetsPerSecond: positiveInteger,
		maximumDatagramPayloadBytes: positiveInteger,
		flowsPerSource: positiveInteger,
		packetsPerSecondPerSource: positiveInteger,
	})
);

const edgeUdpRouteSchema = contract(
	'EdgeUdpRoute',
	edgeRouteBaseFields.extend({
		protocol: z.literal(NETWORK_PROTOCOL.UDP),
		publicPort: networkPort,
		policy: edgeUdpRoutePolicySchema,
	})
);

export type EdgeUdpRouteDto = z.input<typeof edgeUdpRouteSchema>;

const edgeMaintenancePageSchema = contract(
	'EdgeMaintenancePage',
	z.object({
		serviceId: z.uuid(),
		stopped: z.boolean().meta({
			description:
				'Whether the routes answer that the service does not run instead of with its maintenance page',
		}),
		htmlDigest: sha256Hex.nullable().meta({
			description:
				"SHA-256 digest of the service's own maintenance page, which the edge reads by service; null serves the default page",
		}),
		routes: z.array(
			contract(
				'EdgeMaintenanceRoute',
				z.object({ hostname: z.string(), path: z.string() })
			)
		),
	})
);

export type EdgeMaintenancePageDto = z.input<typeof edgeMaintenancePageSchema>;

export const edgeMaintenanceHtmlSchema = contract(
	'EdgeMaintenanceHtml',
	z.object({
		html: z.string().nullable().meta({
			description:
				'HTML document of the maintenance page; null when the service has none',
		}),
	})
);

export type EdgeMaintenanceHtmlDto = z.input<typeof edgeMaintenanceHtmlSchema>;

export const edgeRouteSnapshotSchema = contract(
	'EdgeRouteSnapshot',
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
		maintenancePages: z.array(edgeMaintenancePageSchema).meta({
			description:
				'Services whose domains answer with a maintenance page, whether or not they have a backend, and paths of services without a backend that another service of the same host would answer otherwise',
		}),
	})
);

export type EdgeRouteSnapshotDto = z.input<typeof edgeRouteSnapshotSchema>;
