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

export const VolumeMachineRetirement = {
	HOST: 'host',
	HELD: 'held',
	ERASED: 'erased',
} as const;

export type VolumeMachineRetirement =
	(typeof VolumeMachineRetirement)[keyof typeof VolumeMachineRetirement];

interface RetirementCopy {
	subject: (volumes: string) => string;
	lead: string;
	unsaved: string;
	unsavedChanges: string;
}

const DATA_LOST: Pick<RetirementCopy, 'unsaved' | 'unsavedChanges'> = {
	unsaved:
		'it had no backup, so its data was lost. Delete it to free the name.',
	unsavedChanges: 'changes after that were lost',
};

const RETIREMENT_COPY: Record<VolumeMachineRetirement, RetirementCopy> = {
	[VolumeMachineRetirement.HOST]: {
		subject: (volumes) => `The machine that stored ${volumes} was retired`,
		lead: 'Its host decommissioned the machine, so volumes stored on it can no longer be attached there. While the machine was online, Snapflow took a final backup of each volume it could reach. What happened to each of your volumes:',
		...DATA_LOST,
	},
	[VolumeMachineRetirement.HELD]: {
		subject: (volumes) =>
			`The machine that stored ${volumes} was taken out of service`,
		lead: 'Snapflow had to stop service on the machine for legal reasons and took it out of service, so volumes stored on it cannot be attached there. Before that, Snapflow took a final backup of each volume it could reach. Where each of your volumes stands:',
		unsaved:
			'it has no backup. Its data is still on the machine and cannot be reached now. It is lost if the machine is erased; we tell you when that happens.',
		unsavedChanges: 'changes after that cannot be reached now',
	},
	[VolumeMachineRetirement.ERASED]: {
		subject: (volumes) => `The machine that stored ${volumes} was erased`,
		lead: 'Snapflow had to stop service on the machine for legal reasons, and the machine has now erased its disks. Before that, Snapflow took a final backup of each volume it could reach. What happened to each of your volumes:',
		...DATA_LOST,
	},
};

export interface VolumeMachineRetiredNotice {
	retirement: VolumeMachineRetirement;
	withdrawnAt: Date | null;
	volumes: readonly [RetiredVolume, ...RetiredVolume[]];
}

function volumeLine(
	volume: RetiredVolume,
	withdrawnAt: Date | null,
	copy: RetirementCopy
): string {
	if (!volume.backupArtifactId || !volume.lastBackupAt) {
		return `${volume.name}: ${copy.unsaved}`;
	}
	const backedUpAt = NOTICE_DATE_FORMAT.format(volume.lastBackupAt);
	return withdrawnAt && volume.lastBackupAt >= withdrawnAt
		? `${volume.name}: saved in a final backup at ${backedUpAt}. Restore it to use it again.`
		: `${volume.name}: last backed up at ${backedUpAt}; ${copy.unsavedChanges}. Restore it to use that backup.`;
}

export function volumeMachineRetiredNoticeCopy({
	retirement,
	withdrawnAt,
	volumes,
}: VolumeMachineRetiredNotice): NoticeCopy {
	const [first, ...rest] = volumes;
	const copy = RETIREMENT_COPY[retirement];
	const subject = copy.subject(
		rest.length === 0 ? first.name : `${volumes.length} of your volumes`
	);
	const unlisted = volumes.length - MAXIMUM_LISTED_VOLUMES;
	return {
		subject,
		heading: subject,
		paragraphs: [
			copy.lead,
			...volumes
				.slice(0, MAXIMUM_LISTED_VOLUMES)
				.map((volume) => volumeLine(volume, withdrawnAt, copy)),
			...(unlisted > 0
				? [`${unlisted} more volumes are listed in the dashboard.`]
				: []),
		],
		note: 'Restoring a volume moves it to another machine from its latest backup. Sandboxes can use it again once the restore finishes.',
		action: { label: 'View volumes', path: DASHBOARD_NOTICE_PATH.VOLUMES },
	};
}
