/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type BannedHardware,
	BannedHardwareSortField,
	FingerprintKind,
} from '@snapflow/api-client';
import * as z from 'zod';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';

export const FINGERPRINT_KIND_LABELS = {
	[FingerprintKind.SmbiosUuid]: 'System UUID',
	[FingerprintKind.BoardSerial]: 'Mainboard serial',
	[FingerprintKind.DiskSerial]: 'Disk serial',
	[FingerprintKind.DiskWwid]: 'Disk WWID',
	[FingerprintKind.GpuUuid]: 'GPU UUID',
} as const satisfies Record<FingerprintKind, string>;

export const BANNED_HARDWARE_KIND_OPTIONS = Object.values(FingerprintKind).map(
	(kind) => ({ label: FINGERPRINT_KIND_LABELS[kind], value: kind })
);

export const BANNED_HARDWARE_SORT_OPTIONS = [
	{ id: 'banned', label: 'Banned' },
	{ id: 'review', label: 'Review due' },
] as const;

export const BANNED_HARDWARE_SORT_FIELDS = {
	banned: BannedHardwareSortField.BannedAt,
	review: BannedHardwareSortField.ReviewAt,
} as const satisfies Record<
	SortColumn<typeof BANNED_HARDWARE_SORT_OPTIONS>,
	BannedHardwareSortField
>;

export const BANNED_HARDWARE_FILTER_KEYS = ['kind'] as const;

export const bannedHardwareSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['banned', 'review']),
	kind: searchParamArray(z.enum(FingerprintKind)).catch([]),
});

export function bannedHardwareSource(ban: BannedHardware): string | null {
	return ban.abuseCaseId ?? ban.verificationReviewId;
}
