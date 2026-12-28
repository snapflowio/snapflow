/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Volume } from '../entities/volume.entity';

export function grownSizeGiB({
	sizeGiB,
	targetSizeGiB,
}: Pick<Volume, 'sizeGiB' | 'targetSizeGiB'>): number {
	return Math.max(sizeGiB, targetSizeGiB ?? 0);
}

type SizedVolume = Pick<Volume, 'sizeGiB' | 'attemptedSizeGiB'>;

export function recordResizeAttempt(
	volume: SizedVolume,
	targetSizeGiB: number
): void {
	volume.attemptedSizeGiB = Math.max(
		volume.attemptedSizeGiB ?? 0,
		targetSizeGiB
	);
}

export function settleDiskSize(volume: SizedVolume, sizeGiB: number): void {
	volume.sizeGiB = sizeGiB;
	if ((volume.attemptedSizeGiB ?? 0) <= sizeGiB) {
		volume.attemptedSizeGiB = null;
	}
}

export function provisionedSizeGiB({
	sizeGiB,
	attemptedSizeGiB,
}: SizedVolume): number {
	return Math.max(sizeGiB, attemptedSizeGiB ?? 0);
}
