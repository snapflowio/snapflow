/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { nonBlankString } from '../fields/machine-contract.field';
import { registrySchema } from './registry.dto';

export const snapshotSandboxPayloadSchema = contract(
	'SnapshotSandboxPayload',
	z.object({
		reference: nonBlankString,
		registry: registrySchema,
		assignmentGeneration: positiveInteger,
	})
);

export type SnapshotSandboxPayload = z.input<
	typeof snapshotSandboxPayloadSchema
>;

export const buildContextSchema = contract(
	'BuildContext',
	z.object({ hash: nonBlankString, downloadUrl: httpProtocolUrl })
);

export type BuildContext = z.input<typeof buildContextSchema>;

export const buildSnapshotPayloadSchema = contract(
	'BuildSnapshotPayload',
	z
		.object({
			contexts: z.array(buildContextSchema),
			dockerfile: nonBlankString,
			ownerId: nonBlankString,
			pushToInternalRegistry: z.boolean(),
			registry: registrySchema.optional(),
			snapshot: nonBlankString,
			sourceRegistries: z.array(registrySchema),
			buildLogUploadUrl: httpProtocolUrl,
			cacheRegistry: registrySchema,
		})
		.superRefine((payload, context) => {
			if (payload.pushToInternalRegistry && payload.registry === undefined) {
				context.addIssue({
					code: 'custom',
					path: ['registry'],
					message: 'Required when pushing to the internal registry',
				});
			}
		})
);

export type BuildSnapshotPayload = z.input<typeof buildSnapshotPayloadSchema>;

export const publishSnapshotPayloadSchema = contract(
	'PublishSnapshotPayload',
	z.object({
		sourceRef: nonBlankString,
		sourceRegistry: registrySchema.optional(),
		destinationRef: nonBlankString,
		destinationRegistry: registrySchema,
	})
);

export type PublishSnapshotPayload = z.input<
	typeof publishSnapshotPayloadSchema
>;

export const inspectSnapshotPayloadSchema = contract(
	'InspectSnapshotPayload',
	z.object({
		registry: registrySchema.optional(),
		snapshot: nonBlankString,
	})
);

export type InspectSnapshotPayload = z.input<
	typeof inspectSnapshotPayloadSchema
>;
