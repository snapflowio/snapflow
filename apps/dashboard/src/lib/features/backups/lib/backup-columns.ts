/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RecurringBackup } from '#lib/api/backups.ts';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import {
	GROW_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import { cronLabel } from '#lib/utils/cron.ts';

const NAME_COLUMN_GROW = 1.5;

interface BackupColumnsOptions<TBackup extends RecurringBackup> {
	nameHeader: string;
	label: (backup: TBackup) => string;
	sublabel: (backup: TBackup) => string;
	destinationName: (backup: TBackup) => string;
}

export function backupColumns<TBackup extends RecurringBackup>({
	nameHeader,
	label,
	sublabel,
	destinationName,
}: BackupColumnsOptions<TBackup>): ResourceColumnDefs<TBackup> {
	const column = resourceColumnHelper<TBackup>();
	return [
		column.display({
			id: 'name',
			header: nameHeader,
			meta: { grow: NAME_COLUMN_GROW },
			cell: ({ row }) =>
				resourceTextCell({
					label: label(row.original),
					sublabel: sublabel(row.original),
				}),
		}),
		column.display({
			id: 'schedule',
			header: 'Schedule',
			meta: { ...GROW_COLUMN, visibleFrom: 'lg' },
			cell: ({ row }) =>
				resourceTextCell({
					label: cronLabel(row.original.cronExpression),
					sublabel: row.original.timezone,
				}),
		}),
		column.display({
			id: 'destination',
			header: 'Destination',
			meta: { grow: 1, visibleFrom: 'lg' },
			cell: ({ row }) =>
				resourceTextCell({
					label: destinationName(row.original),
				}),
		}),
		column.display({
			id: 'last',
			header: 'Last backup',
			meta: TIME_COLUMN,
			cell: ({ row }) => timestampCell(row.original.lastSucceededAt, 'Never'),
		}),
		column.display({
			id: 'next',
			header: 'Next run',
			meta: { ...TIME_COLUMN, visibleFrom: 'md' },
			cell: ({ row }) => timestampCell(row.original.nextRunAt, 'Off'),
		}),
	];
}
