/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	JobStatus,
	type MachineDiskCleanup,
	type ReclaimedDisk,
	ReclaimedDiskKind,
} from '@snapflow/api-client';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';

const RECLAIMED_KIND_LABEL = {
	[ReclaimedDiskKind.Image]: 'Cached image',
	[ReclaimedDiskKind.BuildCache]: 'Build cache',
	[ReclaimedDiskKind.Template]: 'Runtime template',
} as const satisfies Record<ReclaimedDiskKind, string>;

const CLEANUP_STATUS = {
	[JobStatus.Pending]: { label: 'Waiting for the machine', variant: 'neutral' },
	[JobStatus.InProgress]: { label: 'Freeing disk space', variant: 'neutral' },
	[JobStatus.Completed]: { label: 'Finished', variant: 'success' },
	[JobStatus.Failed]: { label: 'Failed', variant: 'error' },
} as const satisfies Record<
	JobStatus,
	{ label: string; variant: 'neutral' | 'success' | 'error' }
>;

const LOG_FIELD_SEPARATOR = '  ';

export const NOTHING_RECLAIMED =
	'Nothing could be deleted: every cached item is in use or still wanted.';

export function diskCleanupStatus(cleanup: MachineDiskCleanup) {
	return CLEANUP_STATUS[cleanup.status];
}

export function diskCleanupSummary(cleanup: MachineDiskCleanup): string | null {
	const result = cleanup.result;
	if (!result) return null;
	return `Deleted ${result.reclaimed.length} cached ${result.reclaimed.length === 1 ? 'item' : 'items'} holding ${formatBytes(result.reclaimedBytes)}. Free space went from ${formatBytes(result.availableBytesBefore)} to ${formatBytes(result.availableBytesAfter)} of ${formatBytes(result.filesystemBytes)}.`;
}

function reclaimedLine(item: ReclaimedDisk): string {
	return [
		RECLAIMED_KIND_LABEL[item.kind],
		formatBytes(item.bytes),
		item.item,
	].join(LOG_FIELD_SEPARATOR);
}

export function diskCleanupLogLines(cleanup: MachineDiskCleanup): string[] {
	const reclaimed = cleanup.result?.reclaimed ?? [];
	if (cleanup.result && reclaimed.length === 0) return [NOTHING_RECLAIMED];
	return reclaimed.map(reclaimedLine);
}

export const freeDiskSpaceCopy: ConfirmCopy = {
	title: 'Free disk space?',
	text: [
		'The machine deletes every cached image, build cache and runtime template that no workload is using. ',
		{ text: 'Workload disks and volumes are never touched.', bold: true },
		' Deployments that need a deleted image download it again, so their next start is slower.',
	],
	confirmLabel: 'Free disk space',
};
