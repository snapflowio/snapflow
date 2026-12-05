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
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { exposureBackendStateSchema } from '../enums/exposure-backend-state.enum';
import type { ExposureCutoverPair } from '../types/exposure-cutover.types';

export const exposureCutoverSchema = contract(
	'ExposureCutoverDto',
	z.object({
		backendId: z.uuid(),
		exposureId: z.uuid(),
		edgeId: z.uuid(),
		predecessorBackendId: z.uuid(),
		predecessorEdgeId: z.uuid(),
		state: exposureBackendStateSchema,
		startedAt: nullableTimestamp,
		dnsActivatedAt: nullableTimestamp,
		verifiedAt: nullableTimestamp,
	})
);

export type ExposureCutoverDto = z.input<typeof exposureCutoverSchema>;

export function toExposureCutoverDto({
	candidate,
	predecessor,
}: ExposureCutoverPair): ExposureCutoverDto {
	return {
		backendId: candidate.id,
		exposureId: candidate.exposureId,
		edgeId: candidate.edgeId,
		predecessorBackendId: predecessor.id,
		predecessorEdgeId: predecessor.edgeId,
		state: candidate.state,
		startedAt: toIsoStringOrNull(candidate.cutoverStartedAt),
		dnsActivatedAt: toIsoStringOrNull(candidate.dnsActivatedAt),
		verifiedAt: toIsoStringOrNull(candidate.cutoverVerifiedAt),
	};
}
