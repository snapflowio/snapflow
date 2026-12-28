/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	LogVolumeAddition,
	StoredLogVolume,
} from '../queries/log-volume.query';
import type { AuthorizedLogSource } from '../types/log-source.types';

export interface LogUpload {
	source: AuthorizedLogSource;
	objectKey: string;
	bytes: number;
}

export function logVolumesOf(
	machineId: string,
	uploads: readonly LogUpload[]
): LogVolumeAddition[] {
	const volumes = new Map<string, LogVolumeAddition>();
	for (const { source, bytes } of uploads) {
		if (!source.organizationId) continue;
		const { organizationId, kind } = source;
		const key = `${organizationId}:${kind}`;
		const counted = volumes.get(key)?.bytes ?? 0;
		volumes.set(key, {
			organizationId,
			kind,
			machineId,
			bytes: counted + bytes,
		});
	}
	return [...volumes.entries()]
		.sort(([left], [right]) => left.localeCompare(right))
		.map(([, volume]) => volume);
}

export function fitsLogBudget(
	requestedBytes: number,
	{ bytes, machineBytes, machines }: StoredLogVolume,
	dailyBytes: number
): boolean {
	return (
		bytes + requestedBytes <= dailyBytes ||
		machineBytes + requestedBytes <= dailyBytes / machines
	);
}
