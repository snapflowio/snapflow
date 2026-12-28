/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GpuType } from '@snapflow/api-client';
import { GPU_CATALOG } from '@snapflow/schemas/gpu/constants/gpu-catalog.constants';
import { findGpuCard } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';

export const ANY_GPU_MODEL = '';
export const ANY_GPU_MODEL_LABEL = 'Any model';

export const RentalType = {
	OnDemand: 'on-demand',
	Interruptible: 'interruptible',
} as const;

export type RentalType = (typeof RentalType)[keyof typeof RentalType];

export const RENTAL_TYPE_LABELS: Readonly<Record<RentalType, string>> = {
	[RentalType.OnDemand]: 'On-demand',
	[RentalType.Interruptible]: 'Interruptible',
};

export const RENTAL_TYPE_OPTIONS = Object.values(RentalType).map((value) => ({
	label: RENTAL_TYPE_LABELS[value],
	value,
}));

export const RENTAL_TYPE_HINTS: Readonly<Record<RentalType, string>> = {
	[RentalType.OnDemand]:
		'Runs until you stop it. If no GPU is free for on-demand work, Interruptible has more to choose from.',
	[RentalType.Interruptible]:
		'Costs less. It can be stopped at any time, by the host or for on-demand work.',
};

export function rentalType(interruptible: boolean): RentalType {
	return interruptible ? RentalType.Interruptible : RentalType.OnDemand;
}

export function isInterruptible(value: string): boolean {
	return value === RentalType.Interruptible;
}

export function isGpuType(value: string): value is GpuType {
	return findGpuCard(value) !== undefined;
}

export function gpuCardOptions(
	allowedGpuTypes: readonly GpuType[] | undefined
): ChipOption<GpuType>[] {
	return GPU_CATALOG.filter(
		({ type }) => allowedGpuTypes?.includes(type) ?? true
	).map(({ type, name }) => ({ label: name, value: type }));
}

export function gpuModelOptions(
	allowedGpuTypes: readonly GpuType[] | undefined
): ChipOption[] {
	return [
		{ label: ANY_GPU_MODEL_LABEL, value: ANY_GPU_MODEL },
		...gpuCardOptions(allowedGpuTypes),
	];
}
