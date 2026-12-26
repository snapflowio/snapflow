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
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import type { SanctionsListSource } from '../../entities/sanctions/sanctions-list-source.entity';
import { sanctionsListSourceSchema } from '../../enums/sanctions/sanctions-list-source.enum';

export const sanctionsListStatusSchema = contract(
	'SanctionsListStatus',
	z.object({
		source: sanctionsListSourceSchema,
		version: z.string(),
		publishedAt: z.iso.datetime(),
		partyCount: z.number().int(),
		addressCount: z.number().int(),
		syncedAt: z.iso.datetime(),
		heldVersion: z.string().nullable().meta({
			description:
				'A newer version held because it grew or shrank more than a normal update; it is stored by the next list sync once approved',
		}),
		heldReason: z.string().nullable(),
		heldAt: nullableTimestamp,
		approvedVersion: z.string().nullable(),
	})
);

export type SanctionsListStatusDto = z.input<typeof sanctionsListStatusSchema>;

export function toSanctionsListStatusDto(
	stored: SanctionsListSource
): SanctionsListStatusDto {
	return {
		source: stored.source,
		version: stored.version,
		publishedAt: stored.publishedAt.toISOString(),
		partyCount: stored.partyCount,
		addressCount: stored.addressCount,
		syncedAt: stored.syncedAt.toISOString(),
		heldVersion: stored.heldVersion,
		heldReason: stored.heldReason,
		heldAt: toIsoStringOrNull(stored.heldAt),
		approvedVersion: stored.approvedVersion,
	};
}
