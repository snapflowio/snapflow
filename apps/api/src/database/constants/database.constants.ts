/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DATABASE_DATA_MOUNT_NAME = 'data';

export const DATABASE_REBUILD_DEPLOYMENT = {
	title: 'Database rebuild',
	description: 'Starts over with an empty data volume',
} as const;

export const DATABASE_DATA_VOLUME_DEPLOYMENT = {
	title: 'Data volume change',
	description: 'Starts with the data of another volume',
} as const;

export const DATABASE_LOG = {
	awaitingReplaced:
		'Waiting for the replaced containers to stop before the database starts again',
	unfinishedFirstStart:
		'The first start of this database did not finish, so its incomplete data is deleted and it starts with an empty volume',
	upgrade: (from: string, to: string) =>
		`The data was last used by version ${from}. Version ${to} upgrades it in place, and the older version cannot read it afterwards`,
	unknownVersion: (image: string, dataImage: string) =>
		`The data was last used by ${dataImage}. At least one of the two images does not report its version, so it was not checked whether ${image} can read the data`,
} as const;
