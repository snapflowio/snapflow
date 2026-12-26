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
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import { containerRestartPolicyKindSchema } from '../../../workload/enums/container-restart-policy-kind.enum';
import { guestCapabilitySchema } from '../../../workload/enums/guest-capability.enum';
import { workloadModeSchema } from '../../../workload/enums/workload-mode.enum';
import {
	exactlyOneOf,
	nonBlankString,
	uint64,
} from '../fields/machine-contract.field';
import { volumeAttachmentSchema } from './volume-attachment.dto';
import { workloadPodSchema } from './workload-pod.dto';

export const cpuShareSchema = contract(
	'CpuShare',
	z.object({
		group: nonBlankString.meta({
			description:
				'Workloads of one group may always share cores; workloads of different groups only on a machine that isolates them from each other',
		}),
		guaranteedMilliVcpus: positiveInteger.meta({
			description:
				'Thousandths of a vCPU the workload always gets; it uses more, up to cpuQuota, while the machine has room',
		}),
	})
);

export type CpuShare = z.input<typeof cpuShareSchema>;

export const workloadResourcesSchema = contract(
	'WorkloadResources',
	z.object({
		cpuQuota: positiveInteger,
		cpuShare: cpuShareSchema.optional().meta({
			description:
				'Set when the vCPUs are shared; absent means dedicated cores',
		}),
		gpuQuota: nonnegativeInteger,
		screenGpu: z.boolean().optional().meta({
			description:
				'Allows a GPU that draws the screen of the host; set for interruptible work only',
		}),
		memoryQuota: positiveInteger,
		storageQuota: positiveInteger,
	})
);

export type WorkloadResources = z.input<typeof workloadResourcesSchema>;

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

export const workloadPodSourceSchema = contract(
	'WorkloadPodSource',
	z.object({})
);

export const workloadBackupSourceSchema = contract(
	'WorkloadBackupSource',
	z.object({ ref: nonBlankString })
);

export const workloadForkSourceSchema = contract(
	'WorkloadForkSource',
	z.object({
		sourceWorkloadId: z.uuid(),
		snapshotDiskGib: nonnegativeInteger,
	})
);

const WORKLOAD_SOURCE_KINDS = ['pod', 'backup', 'fork'] as const;

export type WorkloadSourceKind = (typeof WORKLOAD_SOURCE_KINDS)[number];

export const workloadSourceSchema = contract(
	'WorkloadSource',
	z
		.object({
			pod: workloadPodSourceSchema.optional(),
			backup: workloadBackupSourceSchema.optional(),
			fork: workloadForkSourceSchema.optional(),
		})
		.superRefine(exactlyOneOf(WORKLOAD_SOURCE_KINDS))
		.meta({
			description:
				'Where the workload starts from: its pod images, a backup of its pod, or a fork of another workload; exactly one is set',
		})
);

export type WorkloadSource = z.input<typeof workloadSourceSchema>;

export const workloadRestartSchema = contract(
	'WorkloadRestart',
	z.object({
		policy: containerRestartPolicyKindSchema,
		maxRetries: nonnegativeInteger.optional().meta({
			description: 'Most restarts in a row; absent restarts without limit',
		}),
	})
);

export type WorkloadRestart = z.input<typeof workloadRestartSchema>;

export const workloadSpecSchema = contract(
	'WorkloadSpec',
	z
		.object({
			source: workloadSourceSchema,
			pod: workloadPodSchema.optional(),
			mode: workloadModeSchema,
			capabilities: z.array(guestCapabilitySchema),
			name: z.string().optional(),
			resources: workloadResourcesSchema,
			volumes: z.array(volumeAttachmentSchema),
			network: networkPolicySchema,
			labels: z.record(z.string(), z.string()),
			restart: workloadRestartSchema,
		})
		.superRefine((spec, context) => {
			if ((spec.pod === undefined) !== (spec.source.fork !== undefined)) {
				context.addIssue({
					code: 'custom',
					path: ['pod'],
					message: 'Required unless the workload is a fork',
				});
			}
		})
		.meta({
			description:
				'What the workload runs; a fork inherits the pod of its source',
		})
);

export type WorkloadSpec = z.input<typeof workloadSpecSchema>;

export function workloadSourceKind(source: WorkloadSource): WorkloadSourceKind {
	const kind = WORKLOAD_SOURCE_KINDS.find((key) => source[key] !== undefined);
	if (kind === undefined) {
		throw new Error('The workload spec has no source');
	}
	return kind;
}
