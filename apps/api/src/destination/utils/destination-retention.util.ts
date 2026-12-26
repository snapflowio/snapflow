/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import type {
	DestinationFile,
	DestinationRetention,
} from '../types/destination.types';

export function newestFirst(
	files: readonly DestinationFile[]
): DestinationFile[] {
	return files.toSorted(
		(left, right) =>
			right.modifiedAt.getTime() - left.modifiedAt.getTime() ||
			right.key.localeCompare(left.key)
	);
}

export function expiredFiles(
	files: readonly DestinationFile[],
	{ keepLatest, maximumAgeDays, maximumTotalBytes }: DestinationRetention,
	now: Date
): DestinationFile[] {
	const limit = {
		files: keepLatest || Number.POSITIVE_INFINITY,
		ageMilliseconds: maximumAgeDays
			? maximumAgeDays * MILLISECONDS_PER_DAY
			: Number.POSITIVE_INFINITY,
		bytes: maximumTotalBytes || Number.POSITIVE_INFINITY,
	};
	let totalBytes = 0;
	return newestFirst(files).filter((file, position) => {
		totalBytes += file.sizeBytes;
		return (
			position > 0 &&
			(position >= limit.files ||
				now.getTime() - file.modifiedAt.getTime() > limit.ageMilliseconds ||
				totalBytes > limit.bytes)
		);
	});
}
