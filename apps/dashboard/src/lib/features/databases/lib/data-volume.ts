/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Volume } from '@snapflow/api-client';
import * as z from 'zod';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { databaseDataLabel } from '#lib/features/services/lib/database-engine.ts';
import { formatDate } from '#lib/utils/format.ts';

const DETAIL_SEPARATOR = ' · ';

export const changeVolumeFormSchema = z.object({
	volumeId: z.string().min(1, 'Choose a volume'),
});

export function dataVolumeOption({
	id,
	name,
	sizeGiB,
	databaseData,
	lastUsedAt,
}: Volume): ChipOption {
	const details = [`${sizeGiB} GiB`];
	if (databaseData) details.unshift(databaseDataLabel(databaseData));
	if (lastUsedAt) details.push(`last used ${formatDate(lastUsedAt)}`);
	return {
		value: id,
		label: name,
		description: details.join(DETAIL_SEPARATOR),
	};
}
