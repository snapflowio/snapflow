/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/workload/constants/workload.constants';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import { workloadLifecycleSchema } from '../../../workload/enums/workload-lifecycle.enum';
import { workloadOwnerKindSchema } from '../../../workload/enums/workload-owner-kind.enum';
import { withheldWorkloadReasonSchema } from '../../enums/withheld-workload-reason.enum';
import {
	nonBlankString,
	requireUnique,
	uint64,
} from '../fields/machine-contract.field';
import { desiredImageSchema } from './desired-image.dto';
import { workloadSpecSchema } from './workload-spec.dto';

export const workloadRecoverySchema = contract(
	'WorkloadRecovery',
	z.object({
		errorReason: z.string().optional(),
		backupErrorReason: z.string().optional(),
	})
);

export const workloadDirectivesSchema = contract(
	'WorkloadDirectives',
	z.object({
		forceStop: z.boolean(),
		stopGracePeriodSeconds: nonnegativeInteger
			.max(MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS)
			.optional()
			.meta({
				description:
					'Container stop grace for this stop; overrides the grace of every container',
			}),
		recovery: workloadRecoverySchema.optional(),
	})
);

export type WorkloadDirectives = z.input<typeof workloadDirectivesSchema>;

export const workloadOwnerSchema = contract(
	'WorkloadOwner',
	z.object({
		serviceId: z.uuid().optional(),
		environmentId: z.uuid().optional(),
		sandboxId: z.uuid().optional(),
	})
);

export type WorkloadOwner = z.input<typeof workloadOwnerSchema>;

export const desiredWorkloadSchema = contract(
	'DesiredWorkload',
	z
		.object({
			workloadId: z.uuid(),
			kind: workloadOwnerKindSchema,
			owner: workloadOwnerSchema,
			assignmentGeneration: positiveInteger,
			specGeneration: positiveInteger,
			lifecycle: workloadLifecycleSchema,
			spec: workloadSpecSchema,
			specDigest: sha256Hex.meta({
				description: 'Lowercase hexadecimal SHA-256 of the canonical spec',
			}),
			directives: workloadDirectivesSchema.optional(),
			hasSecrets: z.boolean(),
			restoreFromBackup: nonBlankString.optional(),
		})
		.superRefine((workload, context) => {
			if (
				workload.restoreFromBackup !== undefined &&
				workload.restoreFromBackup !== workload.spec.source.backup?.ref
			) {
				context.addIssue({
					code: 'custom',
					path: ['restoreFromBackup'],
					message: 'Must be the backup source of the spec',
				});
			}
		})
);

export type DesiredWorkload = z.input<typeof desiredWorkloadSchema>;

export const withheldWorkloadSchema = contract(
	'WithheldWorkload',
	z.object({
		workloadId: z.uuid(),
		reason: withheldWorkloadReasonSchema,
	})
);

export type WithheldWorkload = z.input<typeof withheldWorkloadSchema>;

export const workloadEnvironmentMemberSchema = contract(
	'WorkloadEnvironmentMember',
	z.object({
		workloadId: z.uuid(),
		names: z.array(nonBlankString),
	})
);

export const workloadEnvironmentSchema = contract(
	'WorkloadEnvironment',
	z
		.object({
			id: z.uuid(),
			members: z.array(workloadEnvironmentMemberSchema),
		})
		.meta({
			description:
				'Workloads on the machine that reach each other on every port and resolve each other by name',
		})
);

export type WorkloadEnvironment = z.input<typeof workloadEnvironmentSchema>;

export const machineWorkloadDesiredStateSchema = contract(
	'MachineWorkloadDesiredState',
	z
		.object({
			revision: uint64,
			generatedAt: offsetDateTime,
			expiresAt: offsetDateTime,
			digest: sha256Hex.meta({
				description:
					'Lowercase hexadecimal SHA-256 of the canonical document without its digest',
			}),
			workloads: z.array(desiredWorkloadSchema),
			withheldWorkloads: z.array(withheldWorkloadSchema),
			images: z.array(desiredImageSchema),
			environments: z.array(workloadEnvironmentSchema),
			volumes: z.array(z.uuid()).meta({
				description:
					'Every volume the machine keeps; the machine deletes the other volumes it holds',
			}),
		})
		.superRefine((document, context) => {
			if (Date.parse(document.expiresAt) <= Date.parse(document.generatedAt)) {
				context.addIssue({
					code: 'custom',
					path: ['expiresAt'],
					message: 'Must be after generatedAt',
				});
			}
			requireUnique(
				context,
				[...document.workloads, ...document.withheldWorkloads],
				(workload) => workload.workloadId,
				'workloads'
			);
			requireUnique(context, document.images, (image) => image.ref, 'images');
			requireUnique(
				context,
				document.environments,
				(environment) => environment.id,
				'environments'
			);
			requireUnique(
				context,
				document.volumes,
				(volumeId) => volumeId,
				'volumes'
			);
		})
);

export type MachineWorkloadDesiredState = z.input<
	typeof machineWorkloadDesiredStateSchema
>;
