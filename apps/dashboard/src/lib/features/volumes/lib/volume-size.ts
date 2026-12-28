/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Volume, VolumeState } from '@snapflow/api-client';
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';

type VolumeSize = Pick<Volume, 'sizeGiB' | 'targetSizeGiB'>;

function sizeText(minimum: number, maximum: number, optional = false) {
	return wholeNumberText({
		minimum,
		maximum,
		optional,
		message: `Size must be a whole number from ${minimum} to ${maximum} GiB`,
	});
}

export const newVolumeSizeText = sizeText(
	VOLUME_SIZE_LIMITS.MINIMUM_GIB,
	VOLUME_SIZE_LIMITS.MAXIMUM_CREATED_GIB
);

export const optionalVolumeSizeText = sizeText(
	VOLUME_SIZE_LIMITS.MINIMUM_GIB,
	VOLUME_SIZE_LIMITS.MAXIMUM_CREATED_GIB,
	true
);

function smallestGrowth({ sizeGiB, targetSizeGiB }: VolumeSize): number {
	return targetSizeGiB === null ? sizeGiB + 1 : sizeGiB;
}

export function growVolumeFormSchema(volume: VolumeSize | null) {
	return z.object({
		sizeGiB: volume
			? sizeText(smallestGrowth(volume), VOLUME_SIZE_LIMITS.MAXIMUM_GIB)
			: newVolumeSizeText,
	});
}

export function volumeSizeLabel({
	sizeGiB,
	targetSizeGiB,
}: VolumeSize): string {
	return targetSizeGiB === null
		? `${sizeGiB} GiB`
		: `${sizeGiB} GiB, growing to ${targetSizeGiB} GiB`;
}

export function growVolumeHint(volume: VolumeSize | null): string {
	if (!volume) return 'You can make it larger later, but not smaller.';
	const now = `Now ${volumeSizeLabel(volume)}.`;
	return volume.targetSizeGiB === null
		? `${now} A volume can't shrink.`
		: `${now} Enter ${volume.sizeGiB} to keep the size it has.`;
}

export function canGrowVolume({ state, sizeGiB }: Volume): boolean {
	return (
		state === VolumeState.Ready && sizeGiB < VOLUME_SIZE_LIMITS.MAXIMUM_GIB
	);
}
