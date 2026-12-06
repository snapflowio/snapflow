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
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';
import { int32 } from '../../common/dto/fields/number.field';
import { sha256Hex } from '../../usage/schemas/machine-usage-envelope.schema';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import { exposureBackendStateSchema } from '../enums/exposure-backend-state.enum';
import { machineEdgeBindingDesiredStateSchema } from '../enums/machine-edge-binding-desired-state.enum';
import { networkProtocolSchema } from '../enums/network-protocol.enum';

const generation = int32.min(MINIMUM_POSITIVE_INTEGER);
const port = int32
	.min(NETWORKING_LIMITS.minimumPort)
	.max(NETWORKING_LIMITS.maximumPort);

const machineTunnelTargetSchema = contract(
	'MachineTunnelTargetDto',
	z.object({
		backendId: z.uuid(),
		exposureId: z.uuid(),
		exposureGeneration: generation,
		sandboxId: z.string(),
		assignmentGeneration: generation,
		placementFencingTokenHash: sha256Hex,
		protocol: networkProtocolSchema,
		targetHost: z.string(),
		targetReference: z.string().optional(),
		guestService: z.string().optional().meta({
			description:
				'Host-local authenticated guest service to proxy for this HTTP target',
		}),
		targetPort: port,
		state: exposureBackendStateSchema,
		leaseExpiresAt: z.iso.datetime(),
	})
);

export type MachineTunnelTargetDto = z.input<typeof machineTunnelTargetSchema>;

const machineTunnelBindingSchema = contract(
	'MachineTunnelBindingDto',
	z.object({
		edgeId: z.uuid(),
		edgeHost: z.string(),
		edgePort: port,
		bindingId: z.uuid(),
		bindingRevision: generation,
		bindingDigest: sha256Hex,
		targetRevision: generation,
		targetDigest: sha256Hex,
		desiredState: machineEdgeBindingDesiredStateSchema,
		leaseExpiresAt: z.iso.datetime(),
		targets: z.array(machineTunnelTargetSchema),
	})
);

export type MachineTunnelBindingDto = z.input<
	typeof machineTunnelBindingSchema
>;

export const machineTunnelPlanSchema = contract(
	'MachineTunnelPlanDto',
	z.object({
		machineId: z.uuid(),
		machineSessionGeneration: generation,
		version: z
			.string()
			.meta({ description: 'Monotonic machine tunnel-plan version' }),
		digest: sha256Hex,
		generatedAt: z.iso.datetime(),
		expiresAt: z.iso.datetime(),
		bindings: z.array(machineTunnelBindingSchema),
	})
);

export type MachineTunnelPlanDto = z.input<typeof machineTunnelPlanSchema>;
