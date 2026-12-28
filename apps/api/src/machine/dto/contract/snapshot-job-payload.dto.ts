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
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { nonBlankString } from '../fields/machine-contract.field';
import { registrySchema } from './registry.dto';

export const snapshotWorkloadPayloadSchema = contract(
	'SnapshotWorkloadPayload',
	z.object({
		reference: nonBlankString,
		registry: registrySchema,
		assignmentGeneration: positiveInteger,
	})
);

export type SnapshotWorkloadPayload = z.input<
	typeof snapshotWorkloadPayloadSchema
>;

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
