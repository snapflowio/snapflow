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
import { positiveInteger } from '../../common/dto/fields/number.field';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import {
	EXPOSURE_NAME_PATTERN,
	SYSTEM_EXPOSURE_LEASE,
} from '../constants/exposure.constants';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import type { Exposure } from '../entities/exposure.entity';
import { exposureDesiredStateSchema } from '../enums/exposure-desired-state.enum';
import { exposureKindSchema } from '../enums/exposure-kind.enum';
import { exposureObservedStateSchema } from '../enums/exposure-observed-state.enum';
import { exposureVisibilitySchema } from '../enums/exposure-visibility.enum';
import { networkProtocolSchema } from '../enums/network-protocol.enum';
import { systemExposureServiceSchema } from '../enums/system-exposure-service.enum';
import { exposurePolicySchema } from './exposure-policy.dto';
import { networkPort } from './fields/network-port.field';

const updateExposureFields = z.strictObject({
	targetPort: networkPort,
	policy: exposurePolicySchema,
});

export const createExposureSchema = contract(
	'CreateExposureDto',
	z.strictObject({
		name: z
			.string()
			.max(NETWORKING_LIMITS.maximumNameLength)
			.regex(EXPOSURE_NAME_PATTERN)
			.meta({ example: 'web' }),
		...updateExposureFields.shape,
	})
);

export type CreateExposureDto = z.output<typeof createExposureSchema>;

export const updateExposureSchema = contract(
	'UpdateExposureDto',
	updateExposureFields
);

export type UpdateExposureDto = z.output<typeof updateExposureSchema>;

const exposureEndpointSchema = contract(
	'ExposureEndpointDto',
	z.object({ host: z.string(), port: networkPort })
);

export type ExposureEndpointDto = z.input<typeof exposureEndpointSchema>;

export const exposureSchema = contract(
	'ExposureDto',
	z.object({
		id: z.uuid(),
		organizationId: z.uuid(),
		sandboxId: z.string(),
		name: z.string(),
		kind: exposureKindSchema,
		protocol: networkProtocolSchema,
		visibility: exposureVisibilitySchema.optional(),
		systemService: systemExposureServiceSchema.optional(),
		targetPort: z.int(),
		policy: exposurePolicySchema,
		desiredState: exposureDesiredStateSchema,
		observedState: exposureObservedStateSchema,
		generation: positiveInteger,
		platformHostname: z.string().optional(),
		originHostname: z.string().optional(),
		endpoint: exposureEndpointSchema.optional().meta({
			description:
				'Public address that serves a TCP or UDP exposure once it is active.',
		}),
		lastError: z.string().optional(),
		systemRequestedUntil: z.iso.datetime().optional(),
		createdAt: z.iso.datetime(),
		updatedAt: z.iso.datetime(),
	})
);

export type ExposureDto = z.input<typeof exposureSchema>;

export function toExposureDto(
	exposure: Exposure,
	endpoint?: ExposureEndpointDto
): ExposureDto {
	return {
		id: exposure.id,
		organizationId: exposure.organizationId,
		sandboxId: exposure.sandboxId,
		name: exposure.name,
		kind: exposure.kind,
		protocol: exposure.protocol,
		visibility: exposure.visibility ?? undefined,
		systemService: exposure.systemService ?? undefined,
		targetPort: exposure.targetPort,
		policy: exposure.policy,
		desiredState: exposure.desiredState,
		observedState: exposure.observedState,
		generation: exposure.generation,
		platformHostname: exposure.platformHostname ?? undefined,
		originHostname: exposure.originHostname ?? undefined,
		endpoint,
		lastError: exposure.lastError ?? undefined,
		systemRequestedUntil: toIsoStringOrUndefined(exposure.systemRequestedUntil),
		createdAt: exposure.createdAt.toISOString(),
		updatedAt: exposure.updatedAt.toISOString(),
	};
}

export const requestSystemExposureSchema = contract(
	'RequestSystemExposureDto',
	z.strictObject({
		durationSeconds: z
			.int()
			.min(SYSTEM_EXPOSURE_LEASE.minimumDurationSeconds)
			.max(SYSTEM_EXPOSURE_LEASE.maximumDurationSeconds)
			.default(SYSTEM_EXPOSURE_LEASE.defaultDurationSeconds),
	})
);

export type RequestSystemExposureDto = z.output<
	typeof requestSystemExposureSchema
>;
