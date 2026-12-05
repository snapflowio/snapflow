/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { exposureBackendStateSchema } from '../enums/exposure-backend-state.enum';
import { machineEdgeBindingDesiredStateSchema } from '../enums/machine-edge-binding-desired-state.enum';
import { networkProtocolSchema } from '../enums/network-protocol.enum';

const machineTunnelTargetSchema = z.object({
	backendId: z.string(),
	exposureId: z.string(),
	exposureGeneration: z.int(),
	sandboxId: z.string(),
	assignmentGeneration: z.int(),
	placementFencingTokenHash: z.string(),
	protocol: networkProtocolSchema,
	targetHost: z.string(),
	targetReference: z.string().optional(),
	guestService: z.string().optional(),
	targetPort: z.int(),
	state: exposureBackendStateSchema,
	leaseExpiresAt: z.string(),
});

export type MachineTunnelTargetDto = z.input<typeof machineTunnelTargetSchema>;

const machineTunnelBindingSchema = z.object({
	edgeId: z.string(),
	edgeHost: z.string(),
	edgePort: z.int(),
	bindingId: z.string(),
	bindingRevision: z.int(),
	bindingDigest: z.string(),
	targetRevision: z.int(),
	targetDigest: z.string(),
	desiredState: machineEdgeBindingDesiredStateSchema,
	leaseExpiresAt: z.string(),
	targets: z.array(machineTunnelTargetSchema),
});

export type MachineTunnelBindingDto = z.input<
	typeof machineTunnelBindingSchema
>;

const machineTunnelPlanSchema = z.object({
	machineId: z.string(),
	machineSessionGeneration: z.int(),
	version: z.string(),
	digest: z.string(),
	generatedAt: z.string(),
	expiresAt: z.string(),
	bindings: z.array(machineTunnelBindingSchema),
});

export type MachineTunnelPlanDto = z.input<typeof machineTunnelPlanSchema>;
