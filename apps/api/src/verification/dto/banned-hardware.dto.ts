/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SortDirection,
	sortDirectionSchema,
} from '@snapflow/schemas/common/enums/sort-direction.enum';
import {
	queryArray,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { BANNED_HARDWARE_REASON_MAX_LENGTH } from '@snapflow/schemas/machine/constants/banned-hardware.constants';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { requiredText } from '../../common/dto/fields/text.field';
import type { BannedHardware } from '../entities/banned-hardware.entity';
import {
	BannedHardwareSortField,
	bannedHardwareSortFieldSchema,
} from '../enums/banned-hardware-sort-field.enum';
import { bannedHardwareSourceSchema } from '../enums/banned-hardware-source.enum';
import { fingerprintKindSchema } from '../enums/fingerprint-kind.enum';

export const bannedHardwareSchema = contract(
	'BannedHardware',
	z.object({
		id: z.uuid(),
		kind: fingerprintKindSchema,
		valueDigest: z.string().meta({
			description:
				'SHA-256 of the hardware identifier; the raw value is never stored',
		}),
		machineId: z.uuid().nullable().meta({
			description: 'Machine the hardware was banned from',
		}),
		reason: z.string(),
		abuseCaseId: z.uuid().nullable(),
		verificationReviewId: z.uuid().nullable(),
		bannedBy: z.uuid(),
		bannedAt: z.iso.datetime(),
		reviewAt: z.iso.datetime().meta({
			description: 'When staff must check whether the ban is still needed',
		}),
	})
);

export type BannedHardwareDto = z.input<typeof bannedHardwareSchema>;

export function toBannedHardwareDto(ban: BannedHardware): BannedHardwareDto {
	return {
		id: ban.id,
		kind: ban.kind,
		valueDigest: ban.valueDigest,
		machineId: ban.machineId,
		reason: ban.reason,
		abuseCaseId: ban.abuseCaseId,
		verificationReviewId: ban.verificationReviewId,
		bannedBy: ban.bannedBy,
		bannedAt: ban.bannedAt.toISOString(),
		reviewAt: ban.reviewAt.toISOString(),
	};
}

export const bannedHardwarePageSchema = cursorPage(
	'BannedHardwarePage',
	bannedHardwareSchema
);

export type BannedHardwarePageDto = z.input<typeof bannedHardwarePageSchema>;

export const listBannedHardwareQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	machineId: z.uuid().optional().meta({
		description: 'Only hardware banned from this machine',
	}),
	query: searchQuery(
		'Digest, reason, machine, abuse case or review ID fragment'
	),
	kinds: queryArray(fingerprintKindSchema).meta({
		description: 'Kinds of hardware to include',
	}),
	sort: bannedHardwareSortFieldSchema
		.default(BannedHardwareSortField.BANNED_AT)
		.meta({ description: 'Field to sort by' }),
	order: sortDirectionSchema
		.default(SortDirection.DESC)
		.meta({ description: 'Direction to sort by' }),
});

export type ListBannedHardwareQueryDto = z.output<
	typeof listBannedHardwareQuerySchema
>;

export const banHardwareSchema = contract(
	'BanHardware',
	z.strictObject({
		source: bannedHardwareSourceSchema,
		sourceId: z.uuid().meta({
			description:
				'The abuse case or verification review whose machine hardware is banned',
		}),
		reason: requiredText(BANNED_HARDWARE_REASON_MAX_LENGTH),
	})
);

export type BanHardwareDto = z.output<typeof banHardwareSchema>;

export const hardwareBanSchema = contract(
	'HardwareBan',
	z.object({
		machineId: z.uuid(),
		bannedComponents: z.int().nonnegative().meta({
			description:
				'Hardware identifiers newly banned; identifiers already banned are kept as they are',
		}),
	})
);

export type HardwareBanDto = z.input<typeof hardwareBanSchema>;
