/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BYTES_PER_MIB } from '@snapflow/schemas/common/constants/byte.constants';
import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { identifyGpuCard } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';
import type { ReportedGpuCardDto } from '../dto/machine-gpu-card.dto';
import type { Machine } from '../entities/machine.entity';
import { GpuCardState } from '../enums/gpu-card-state.enum';
import { GpuOfferProblem } from '../enums/gpu-offer-problem.enum';

const RENTABLE_CARD_STATES: ReadonlySet<GpuCardState> = new Set([
	GpuCardState.FREE,
	GpuCardState.RENTED,
]);

type GpuMachine = Pick<
	Machine,
	'gpuCards' | 'stoppedGpuCards' | 'hostSettings' | 'hostPresent'
>;

type GpuAvailability = Pick<
	Machine,
	| 'usableGpuCount'
	| 'onDemandGpuCount'
	| 'unusableGpuHolders'
	| 'offDemandGpuHolders'
	| 'gpuOffered'
>;

export function cardGpuType(
	card: Pick<ReportedGpuCardDto, 'pciDeviceId' | 'memoryMiB'>
): GpuType | null {
	return (
		identifyGpuCard(card.pciDeviceId, card.memoryMiB * BYTES_PER_MIB)?.type ??
		null
	);
}

export function isCardStopped(
	{ stoppedGpuCards }: Pick<Machine, 'stoppedGpuCards'>,
	{ id }: Pick<ReportedGpuCardDto, 'id'>
): boolean {
	return stoppedGpuCards.includes(id);
}

export function gpuOfferProblem(
	cards: readonly ReportedGpuCardDto[]
): GpuOfferProblem | null {
	const types = new Set(cards.map(cardGpuType));
	if (types.has(null)) return GpuOfferProblem.UNSUPPORTED_MODEL;
	return types.size > 1 ? GpuOfferProblem.MIXED_MODELS : null;
}

function holdersOutside(
	cards: readonly ReportedGpuCardDto[],
	rentable: readonly ReportedGpuCardDto[]
): string[] {
	return cards.flatMap((card) =>
		card.workloadId && !rentable.includes(card) ? [card.workloadId] : []
	);
}

export function gpuAvailability(machine: GpuMachine): GpuAvailability {
	const { gpuCards, hostSettings, hostPresent } = machine;
	const screenInUse = hostSettings.rentGpuOnlyWhenIdle && hostPresent;
	const cards = gpuOfferProblem(gpuCards) === null ? gpuCards : [];
	const occupied = cards.some(
		({ state, workloadId }) =>
			state === GpuCardState.RENTED ||
			(state === GpuCardState.CLEANING && workloadId)
	);
	const usable = cards.filter(
		(card) =>
			hostSettings.rentGpu &&
			RENTABLE_CARD_STATES.has(card.state) &&
			!isCardStopped(machine, card) &&
			!(card.drawsScreen && screenInUse)
	);
	const onDemand = usable.filter(({ drawsScreen }) => !drawsScreen);
	return {
		usableGpuCount: usable.length,
		onDemandGpuCount: onDemand.length,
		unusableGpuHolders: holdersOutside(gpuCards, usable),
		offDemandGpuHolders: holdersOutside(gpuCards, onDemand),
		gpuOffered: cards.length > 0 && (hostSettings.rentGpu || occupied),
	};
}

export function gpuCountWhenIdle({
	gpuCards,
	stoppedGpuCards,
	hostSettings,
}: Omit<GpuMachine, 'hostPresent'>): number {
	return gpuAvailability({
		gpuCards,
		stoppedGpuCards,
		hostSettings,
		hostPresent: false,
	}).usableGpuCount;
}
