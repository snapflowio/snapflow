/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Volume } from '../../volume/entities/volume.entity';
import { DASHBOARD_NOTICE_PATH } from '../constants/notice.constants';
import type { NoticeCopy } from '../types/notice.types';
import { NOTICE_DATE_FORMAT } from './notice-format.util';

const MAXIMUM_LISTED_VOLUMES = 10;

type RetiredVolume = Pick<Volume, 'name' | 'backupArtifactId' | 'lastBackupAt'>;

export interface VolumeMachineRetiredNotice {
	withdrawnAt: Date | null;
	volumes: readonly [RetiredVolume, ...RetiredVolume[]];
}

function volumeLine(volume: RetiredVolume, withdrawnAt: Date | null): string {
	if (!volume.backupArtifactId || !volume.lastBackupAt) {
		return `${volume.name}: it had no backup, so its data was lost. Delete it to free the name.`;
	}
	const backedUpAt = NOTICE_DATE_FORMAT.format(volume.lastBackupAt);
	return withdrawnAt && volume.lastBackupAt >= withdrawnAt
		? `${volume.name}: saved in a final backup at ${backedUpAt}. Restore it to use it again.`
		: `${volume.name}: last backed up at ${backedUpAt}; changes after that were lost. Restore it to use that backup.`;
}

export function volumeMachineRetiredNoticeCopy({
	withdrawnAt,
	volumes,
}: VolumeMachineRetiredNotice): NoticeCopy {
	const [first, ...rest] = volumes;
	const subject =
		rest.length === 0
			? `The machine that stored ${first.name} was retired`
			: `The machine that stored ${volumes.length} of your volumes was retired`;
	const unlisted = volumes.length - MAXIMUM_LISTED_VOLUMES;
	return {
		subject,
		heading: subject,
		paragraphs: [
			'Its host decommissioned the machine, so volumes stored on it can no longer be attached there. While the machine was online, Snapflow took a final backup of each volume it could reach. What happened to each of your volumes:',
			...volumes
				.slice(0, MAXIMUM_LISTED_VOLUMES)
				.map((volume) => volumeLine(volume, withdrawnAt)),
			...(unlisted > 0
				? [`${unlisted} more volumes are listed in the dashboard.`]
				: []),
		],
		note: 'Restoring a volume moves it to another machine from its latest backup. Sandboxes can use it again once the restore finishes.',
		action: { label: 'View volumes', path: DASHBOARD_NOTICE_PATH.VOLUMES },
	};
}
