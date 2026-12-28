/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	SERVICE_PORT_DEFAULTS,
	SERVICE_PORT_LIMITS,
} from '@snapflow/schemas/service/constants/service-port.constants';
import { servicePortProtocolSchema } from '@snapflow/schemas/service/enums/service-port-protocol.enum';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { ServicePort } from '../entities/service-port.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const port = z
	.int()
	.min(SERVICE_PORT_LIMITS.MINIMUM_PORT)
	.max(SERVICE_PORT_LIMITS.MAXIMUM_PORT);

const targetPort = port.meta({
	description: 'Port the service listens on inside its container',
	example: 25565,
});

const publishedPort = port.meta({
	description:
		'Preferred public port; when it is taken or outside the reserved range, another free reserved port is allocated',
	example: 25565,
});

const serviceName = z.string().meta({
	description: 'Compose service the port belongs to; null for applications',
});

export const servicePortSchema = contract(
	'ServicePort',
	z.object({
		id: z.string(),
		serviceId: z.string(),
		publishedPort: z.int().meta({
			description:
				'Public port on the Snapflow edge, reserved for this service',
		}),
		targetPort: z.int(),
		protocol: servicePortProtocolSchema,
		serviceName: z.string().nullable(),
		declared: z.boolean().meta({
			description:
				'Whether the Compose file publishes the port; a deployment adds and removes these ports',
		}),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type ServicePortDto = z.input<typeof servicePortSchema>;

export function toServicePortDto(servicePort: ServicePort): ServicePortDto {
	return {
		id: servicePort.id,
		serviceId: servicePort.serviceId,
		publishedPort: servicePort.publishedPort,
		targetPort: servicePort.targetPort,
		protocol: servicePort.protocol,
		serviceName: servicePort.serviceName,
		declared: servicePort.declared,
		createdAt: servicePort.createdAt.toISOString(),
		updatedAt: servicePort.updatedAt.toISOString(),
	};
}

export const createServicePortSchema = contract(
	'CreateServicePort',
	z.strictObject({
		publishedPort: publishedPort.optional(),
		targetPort,
		protocol: servicePortProtocolSchema
			.default(SERVICE_PORT_DEFAULTS.PROTOCOL)
			.meta({ default: SERVICE_PORT_DEFAULTS.PROTOCOL }),
		serviceName: serviceName.optional(),
	})
);

export type CreateServicePortDto = z.output<typeof createServicePortSchema>;

export const updateServicePortSchema = contract(
	'UpdateServicePort',
	z.strictObject({
		publishedPort: publishedPort.optional(),
		targetPort: targetPort.optional(),
		protocol: servicePortProtocolSchema.optional(),
		serviceName: serviceName.nullable().optional(),
	})
);

export type UpdateServicePortDto = z.output<typeof updateServicePortSchema>;
