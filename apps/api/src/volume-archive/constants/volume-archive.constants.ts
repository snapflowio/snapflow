/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const VOLUME_ARCHIVE_DISPATCH_JOB = 'dispatch-volume-archives';
export const VOLUME_ARCHIVE_MAINTENANCE_JOB = 'maintain-volume-archives';

export const VOLUME_ARCHIVE_APP_NAME_BASE = 'volume';

export const VOLUME_ARCHIVE_EXTENSION = 'tar.gz';

export const VOLUME_ARCHIVE_TITLE = {
	BACKUP: (volumeName: string) => `Backup of volume ${volumeName}`,
	RESTORE: (volumeName: string) => `Restore into volume ${volumeName}`,
} as const;

export const VOLUME_RESTORE_NOTE = {
	unchanged: 'The volume was not changed.',
	failed:
		'The file is unpacked completely before it replaces the volume in one step, so the volume holds either its previous content or the whole backup.',
} as const;
