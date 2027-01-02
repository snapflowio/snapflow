/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Volume } from '@snapflow/api-client';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import { pluralize } from '#lib/utils/text.ts';

export function restoreVolumeCopy(volume: Volume): ConfirmCopy {
	const backupTime = volume.lastBackupAt
		? ` of ${formatDateTime(volume.lastBackupAt)}`
		: '';
	return {
		title: 'Restore latest backup',
		text: [
			'This puts the backup',
			backupTime,
			' back on ',
			{ text: volume.name, bold: true },
			'. ',
			{ text: 'Changes made after that backup are lost.', error: true },
			' The volume can move to another machine.',
		],
		confirmLabel: 'Restore backup',
	};
}

export function deleteVolumeCopy(volume: Volume): ConfirmCopy {
	return {
		title: 'Delete volume',
		text: [
			'Are you sure you want to delete ',
			{ text: volume.name, bold: true },
			'? ',
			{ text: 'All data stored on it will be lost.', error: true },
		],
		confirmLabel: 'Delete volume',
	};
}

export function deleteOldDiskCopy(volume: Volume): ConfirmCopy {
	return {
		title: 'Delete old disk',
		text: [
			'This deletes the old disk of ',
			{ text: volume.name, bold: true },
			' on the machine it left. ',
			{
				text: 'Data on it that is newer than the restored backup is lost.',
				error: true,
			},
			' The volume itself stays.',
		],
		confirmLabel: 'Delete old disk',
	};
}

export function deleteVolumesCopy(volumes: readonly Volume[]): ConfirmCopy {
	return {
		title: 'Delete volumes',
		text: [
			'Are you sure you want to delete ',
			{ text: pluralize(volumes.length, 'volume'), bold: true },
			'? ',
			{ text: 'All data stored on them will be lost.', error: true },
		],
		confirmLabel: 'Delete volumes',
	};
}
