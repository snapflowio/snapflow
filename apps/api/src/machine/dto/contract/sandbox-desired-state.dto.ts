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
import { MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/sandbox/constants/workload.constants';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import { sandboxLifecycleSchema } from '../../../sandbox/enums/sandbox-lifecycle.enum';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import { desiredSandboxWithheldReasonSchema } from '../../enums/desired-sandbox-withheld-reason.enum';
import {
	nonBlankString,
	requireUnique,
	uint64,
} from '../fields/machine-contract.field';
import { desiredSnapshotSchema } from './desired-snapshot.dto';
import { sandboxSpecSchema } from './sandbox-spec.dto';

export const sandboxRecoverySchema = contract(
	'SandboxRecovery',
	z.object({
		errorReason: z.string().optional(),
		backupErrorReason: z.string().optional(),
	})
);

export const sandboxDirectivesSchema = contract(
	'SandboxDirectives',
	z.object({
		forceStop: z.boolean(),
		stopGracePeriodSeconds: nonnegativeInteger
			.max(MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS)
			.optional()
			.meta({
				description:
					'Workload stop grace for this stop; overrides the spec workload grace',
			}),
		recovery: sandboxRecoverySchema.optional(),
	})
);

export type SandboxDirectives = z.input<typeof sandboxDirectivesSchema>;

export const desiredSandboxSchema = contract(
	'DesiredSandbox',
	z
		.object({
			sandboxId: z.uuid(),
			assignmentGeneration: positiveInteger,
			specGeneration: positiveInteger,
			lifecycle: sandboxLifecycleSchema,
			spec: sandboxSpecSchema,
			specDigest: sha256Hex.meta({
				description: 'Lowercase hexadecimal SHA-256 of the canonical spec',
			}),
			directives: sandboxDirectivesSchema.optional(),
			hasSecrets: z.boolean(),
			restoreFromBackup: nonBlankString.optional(),
		})
		.superRefine((sandbox, context) => {
			if (
				sandbox.restoreFromBackup !== undefined &&
				sandbox.restoreFromBackup !== sandbox.spec.backup?.ref
			) {
				context.addIssue({
					code: 'custom',
					path: ['restoreFromBackup'],
					message: 'Must be the backup source of the spec',
				});
			}
		})
);

export type DesiredSandbox = z.input<typeof desiredSandboxSchema>;

export const withheldSandboxSchema = contract(
	'WithheldSandbox',
	z.object({
		sandboxId: z.uuid(),
		reason: desiredSandboxWithheldReasonSchema,
	})
);

export type WithheldSandbox = z.input<typeof withheldSandboxSchema>;

export const machineSandboxDesiredStateSchema = contract(
	'MachineSandboxDesiredState',
	z
		.object({
			revision: uint64,
			generatedAt: offsetDateTime,
			expiresAt: offsetDateTime,
			digest: sha256Hex.meta({
				description:
					'Lowercase hexadecimal SHA-256 of the canonical document without its digest',
			}),
			sandboxes: z.array(desiredSandboxSchema),
			withheldSandboxes: z.array(withheldSandboxSchema),
			snapshots: z.array(desiredSnapshotSchema),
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
				[...document.sandboxes, ...document.withheldSandboxes],
				(sandbox) => sandbox.sandboxId,
				'sandboxes'
			);
			requireUnique(
				context,
				document.snapshots,
				(snapshot) => snapshot.ref,
				'snapshots'
			);
		})
);

export type MachineSandboxDesiredState = z.input<
	typeof machineSandboxDesiredStateSchema
>;
