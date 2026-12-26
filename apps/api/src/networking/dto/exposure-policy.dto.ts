/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import { maximumBytes } from '@snapflow/schemas/common/refinements/maximum-bytes.refinement';
import { uniqueItems } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import {
	contract,
	discriminatedContract,
} from '@snapflow/schemas/common/utils/contract.util';
import { HTTP_EXPOSURE_PATH_PATTERN } from '@snapflow/schemas/networking/constants/networking.constants';
import { withoutTrailingSlashes } from '@snapflow/schemas/networking/utils/route-path.util';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../common/dto/fields/number.field';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import { exposureVisibilitySchema } from '../enums/exposure-visibility.enum';
import { httpUpstreamProtocolSchema } from '../enums/http-upstream-protocol.enum';
import { NETWORK_PROTOCOL } from '../enums/network-protocol.enum';
import { proxyProtocolSchema } from '../enums/proxy-protocol.enum';

const HTTP_EXPOSURE_POLICY_DEFAULTS = {
	path: '/',
	stripPath: false,
	forceHttps: true,
} as const;

const timeoutSeconds = nonnegativeInteger.max(
	NETWORKING_LIMITS.maximumTimeoutSeconds
);

const positiveTimeoutSeconds = positiveInteger.max(
	NETWORKING_LIMITS.maximumTimeoutSeconds
);

const connectionOrFlowLimit = positiveInteger.max(
	NETWORKING_LIMITS.maximumConnectionOrFlowLimit
);

const httpExposurePolicySchema = contract(
	'HttpExposurePolicy',
	z.strictObject({
		protocol: z.literal(NETWORK_PROTOCOL.HTTP),
		visibility: exposureVisibilitySchema,
		path: z
			.string()
			.max(NETWORKING_LIMITS.maximumHttpPathLength, { abort: true })
			.regex(HTTP_EXPOSURE_PATH_PATTERN)
			.check(maximumBytes(NETWORKING_LIMITS.maximumHttpPathLength))
			.overwrite(withoutTrailingSlashes)
			.meta({ default: HTTP_EXPOSURE_POLICY_DEFAULTS.path }),
		stripPath: z
			.boolean()
			.meta({ default: HTTP_EXPOSURE_POLICY_DEFAULTS.stripPath }),
		forceHttps: z
			.boolean()
			.meta({ default: HTTP_EXPOSURE_POLICY_DEFAULTS.forceHttps }),
		maxBodyBytes: nonnegativeInteger.max(
			NETWORKING_LIMITS.maximumHttpBodyBytes
		),
		readTimeoutSeconds: timeoutSeconds,
		sendTimeoutSeconds: timeoutSeconds,
		retries: nonnegativeInteger.max(NETWORKING_LIMITS.maximumRetries),
		streaming: z.boolean(),
		upstreamProtocol: httpUpstreamProtocolSchema,
		allowedOrigins: z
			.array(httpProtocolUrl)
			.max(NETWORKING_LIMITS.maximumAllowedOrigins)
			.check(uniqueItems),
		allowCredentials: z.boolean(),
		showBrowserWarning: z.boolean(),
	})
);

const reservePublicPort = z.boolean().optional().meta({
	default: false,
	description:
		'Hold a stable public port, reserved platform-wide, that survives Edge and machine moves',
});

const perSourceLimit = (maximum: number, description: string) =>
	positiveInteger.max(maximum).optional().meta({ description });

const tcpExposurePolicySchema = contract(
	'TcpExposurePolicy',
	z.strictObject({
		protocol: z.literal(NETWORK_PROTOCOL.TCP),
		proxyProtocol: proxyProtocolSchema,
		idleTimeoutSeconds: positiveTimeoutSeconds,
		connectionLimit: connectionOrFlowLimit,
		reservePublicPort,
		connectionsPerSource: perSourceLimit(
			NETWORKING_LIMITS.maximumConnectionsPerSource,
			'Concurrent connections one client address may hold; defaults to connectionLimit'
		),
	})
);

const udpExposurePolicySchema = contract(
	'UdpExposurePolicy',
	z.strictObject({
		protocol: z.literal(NETWORK_PROTOCOL.UDP),
		idleTimeoutSeconds: positiveTimeoutSeconds,
		flowLimit: connectionOrFlowLimit,
		packetsPerSecond: connectionOrFlowLimit,
		maximumDatagramPayloadBytes: positiveInteger.max(
			NETWORKING_LIMITS.maximumDatagramPayloadBytes
		),
		reservePublicPort,
		flowsPerSource: perSourceLimit(
			NETWORKING_LIMITS.maximumFlowsPerSource,
			'Concurrent flows one client address may hold; defaults to flowLimit'
		),
		packetsPerSecondPerSource: perSourceLimit(
			NETWORKING_LIMITS.maximumPacketsPerSecondPerSource,
			'Datagrams per second one client address may send; defaults to packetsPerSecond'
		),
	})
);

export const exposurePolicySchema = discriminatedContract('protocol', [
	httpExposurePolicySchema,
	tcpExposurePolicySchema,
	udpExposurePolicySchema,
]);
