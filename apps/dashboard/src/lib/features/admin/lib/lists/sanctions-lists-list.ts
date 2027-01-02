/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SanctionsListStatus } from '@snapflow/api-client';
import * as z from 'zod';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { SANCTIONS_LIST_LABEL } from '#lib/features/admin/lib/sanctions-labels.ts';

export const SANCTIONS_LIST_SORT_OPTIONS = [
	{ id: 'list', label: 'List' },
	{ id: 'synced', label: 'Synced' },
] as const;

export const SANCTIONS_LIST_SORT_ACCESSORS: ResourceListSortAccessors<
	SanctionsListStatus,
	SortColumn<typeof SANCTIONS_LIST_SORT_OPTIONS>
> = {
	list: (status) => SANCTIONS_LIST_LABEL[status.source],
	synced: (status) => status.syncedAt ?? '',
};

export const SANCTIONS_LIST_FILTER_KEYS = [] as const;

export const sanctionsListsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['list', 'synced']),
});

export function heldUpdateLabel(status: SanctionsListStatus): string | null {
	return status.heldVersion
		? `${status.heldVersion}${status.heldReason ? `: ${status.heldReason}` : ''}`
		: null;
}

export function approveListCopy(status: SanctionsListStatus): ConfirmCopy {
	return {
		title: 'Approve list update',
		text: [
			'Apply version ',
			{ text: status.heldVersion ?? '', bold: true },
			` of the ${SANCTIONS_LIST_LABEL[status.source]} list? `,
			{
				text: 'The sync held it because the list grew or shrank more than a normal update. Check the publisher before approving. The next list sync stores it once approved.',
				error: true,
			},
		],
		confirmLabel: 'Approve list update',
	};
}
