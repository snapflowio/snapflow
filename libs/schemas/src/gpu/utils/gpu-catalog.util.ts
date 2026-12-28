/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { BYTES_PER_GIB } from '../../common/constants/byte.constants';
import { GPU_CAPACITY, GPU_CATALOG } from '../constants/gpu-catalog.constants';

const PERCENT = 100;

export type GpuCard = (typeof GPU_CATALOG)[number];

export function findGpuCard(type: string): GpuCard | undefined {
	return GPU_CATALOG.find((card) => card.type === type);
}

export function gpuCardName(type: string): string {
	return findGpuCard(type)?.name ?? type;
}

export function hasCardMemory(card: GpuCard, memoryBytes: number): boolean {
	return (
		memoryBytes * PERCENT >=
		card.memoryGib * BYTES_PER_GIB * GPU_CAPACITY.MINIMUM_USABLE_PERCENT
	);
}

export function identifyGpuCard(
	pciDeviceId: string,
	memoryBytes: number
): GpuCard | undefined {
	const cards = GPU_CATALOG.filter((card) =>
		card.pciDeviceIds.some((id) => id === pciDeviceId.toLowerCase())
	).sort((left, right) => right.memoryGib - left.memoryGib);
	return cards.find((card) => hasCardMemory(card, memoryBytes)) ?? cards.at(-1);
}
