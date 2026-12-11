/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import {
	contract,
	discriminatedContract,
} from '../../common/utils/contract.util.js';
import { TEMPLATE_EXPOSURE_POLICY_LIMITS } from '../constants/template.constants.js';
import { TEMPLATE_EXPOSURE_PROTOCOL } from '../enums/template-exposure-protocol.enum.js';
import { templateExposureVisibilitySchema } from '../enums/template-exposure-visibility.enum.js';
import { templateHttpUpstreamProtocolSchema } from '../enums/template-http-upstream-protocol.enum.js';
import { templateProxyProtocolSchema } from '../enums/template-proxy-protocol.enum.js';
import { boundedPositiveInteger } from './template-fields.schema.js';

const timeoutSeconds = boundedPositiveInteger(
	TEMPLATE_EXPOSURE_POLICY_LIMITS.maximumTimeoutSeconds
).optional();

const connectionOrFlowLimit = boundedPositiveInteger(
	TEMPLATE_EXPOSURE_POLICY_LIMITS.maximumConnectionOrFlowLimit
).optional();

export const templateHttpExposurePolicySchema = contract(
	'TemplateHttpExposurePolicy',
	z.strictObject({
		protocol: z.literal(TEMPLATE_EXPOSURE_PROTOCOL.HTTP),
		visibility: templateExposureVisibilitySchema,
		maxBodyBytes: boundedPositiveInteger(
			TEMPLATE_EXPOSURE_POLICY_LIMITS.maximumHttpBodyBytes
		).optional(),
		readTimeoutSeconds: timeoutSeconds,
		sendTimeoutSeconds: timeoutSeconds,
		streaming: z.boolean().optional(),
		upstreamProtocol: templateHttpUpstreamProtocolSchema.optional(),
	})
);

export const templateTcpExposurePolicySchema = contract(
	'TemplateTcpExposurePolicy',
	z.strictObject({
		protocol: z.literal(TEMPLATE_EXPOSURE_PROTOCOL.TCP),
		proxyProtocol: templateProxyProtocolSchema.optional(),
		idleTimeoutSeconds: timeoutSeconds,
		connectionLimit: connectionOrFlowLimit,
		connectionsPerSource: connectionOrFlowLimit,
	})
);

export const templateUdpExposurePolicySchema = contract(
	'TemplateUdpExposurePolicy',
	z.strictObject({
		protocol: z.literal(TEMPLATE_EXPOSURE_PROTOCOL.UDP),
		idleTimeoutSeconds: timeoutSeconds,
		flowLimit: connectionOrFlowLimit,
		packetsPerSecond: connectionOrFlowLimit,
		maximumDatagramPayloadBytes: boundedPositiveInteger(
			TEMPLATE_EXPOSURE_POLICY_LIMITS.maximumDatagramPayloadBytes
		).optional(),
		flowsPerSource: connectionOrFlowLimit,
		packetsPerSecondPerSource: connectionOrFlowLimit,
	})
);

export const templateExposurePolicySchema = discriminatedContract('protocol', [
	templateHttpExposurePolicySchema,
	templateTcpExposurePolicySchema,
	templateUdpExposurePolicySchema,
]);

export type TemplateExposurePolicy = z.output<
	typeof templateExposurePolicySchema
>;
