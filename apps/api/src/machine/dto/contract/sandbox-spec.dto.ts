/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { sandboxWorkloadSchema } from '@snapflow/schemas/sandbox/schemas/sandbox-workload.schema';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import { sandboxCapabilitySchema } from '../../../sandbox/enums/sandbox-capability.enum';
import { sandboxModeSchema } from '../../../sandbox/enums/sandbox-mode.enum';
import {
	exactlyOneOf,
	nonBlankString,
	uint64,
} from '../fields/machine-contract.field';
import { volumeAttachmentSchema } from './volume-attachment.dto';

export const sandboxResourcesSchema = contract(
	'SandboxResources',
	z.object({
		cpuQuota: positiveInteger,
		gpuQuota: nonnegativeInteger,
		memoryQuota: positiveInteger,
		storageQuota: positiveInteger,
	})
);

export type SandboxResources = z.input<typeof sandboxResourcesSchema>;

export const networkPolicySchema = contract(
	'NetworkPolicy',
	z.object({
		blockAll: z.boolean(),
		allowList: z.string().optional(),
		domainAllowList: z.string().optional(),
		egressBandwidthBps: uint64.optional(),
		ingressBandwidthBps: uint64.optional(),
		newConnectionsPerSecond: nonnegativeInteger.optional(),
	})
);

export type NetworkPolicy = z.input<typeof networkPolicySchema>;

export const sandboxImageSchema = contract(
	'SandboxImage',
	z.object({ ref: nonBlankString, entrypoint: z.array(z.string()) })
);

export const sandboxBackupSourceSchema = contract(
	'SandboxBackupSource',
	z.object({ ref: nonBlankString })
);

export const sandboxForkSourceSchema = contract(
	'SandboxForkSource',
	z.object({
		sourceSandboxId: z.uuid(),
		snapshotDiskGib: nonnegativeInteger,
	})
);

const SANDBOX_SOURCE_KINDS = ['image', 'backup', 'fork'] as const;

export type SandboxSourceKind = (typeof SANDBOX_SOURCE_KINDS)[number];

export const sandboxSpecSchema = contract(
	'SandboxSpec',
	z
		.object({
			mode: sandboxModeSchema,
			capabilities: z.array(sandboxCapabilitySchema),
			name: z.string().optional(),
			userId: nonBlankString,
			osUser: nonBlankString.optional(),
			resources: sandboxResourcesSchema,
			env: z.record(z.string(), z.string()),
			volumes: z.array(volumeAttachmentSchema),
			network: networkPolicySchema,
			labels: z.record(z.string(), z.string()),
			linkedSandboxId: z.uuid().optional(),
			workload: sandboxWorkloadSchema.optional(),
			image: sandboxImageSchema.optional(),
			backup: sandboxBackupSourceSchema.optional(),
			fork: sandboxForkSourceSchema.optional(),
		})
		.superRefine(exactlyOneOf(SANDBOX_SOURCE_KINDS))
		.meta({
			description:
				'What the sandbox runs; exactly one of image, backup or fork is set',
		})
);

export type SandboxSpec = z.input<typeof sandboxSpecSchema>;

export type SandboxSpecSource = Pick<SandboxSpec, SandboxSourceKind>;

export function sandboxSourceKind(
	source: SandboxSpecSource
): SandboxSourceKind {
	const kind = SANDBOX_SOURCE_KINDS.find((key) => source[key] !== undefined);
	if (kind === undefined) {
		throw new Error('The sandbox spec has no source');
	}
	return kind;
}
