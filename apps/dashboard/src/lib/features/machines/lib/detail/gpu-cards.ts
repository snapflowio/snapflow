/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	GpuCardAction,
	GpuCardState,
	GpuConnection,
	GpuOfferProblem,
	type MachineFull,
	type MachineGpuCard,
} from '@snapflow/api-client';
import { gpuCardName } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { GPU_CONNECTION_LABELS } from '#lib/features/listings/lib/listing-format.ts';
import { mebibytesToGibibytes } from '#lib/features/machines/lib/machine-format.ts';

interface GpuCardStatus {
	label: string;
	variant: BadgeVariant;
}

const STATE_STATUS: Readonly<Record<GpuCardState, GpuCardStatus>> = {
	[GpuCardState.Free]: { label: 'Free', variant: 'outline' },
	[GpuCardState.Rented]: { label: 'Rented', variant: 'success' },
	[GpuCardState.Cleaning]: { label: 'Cleaning', variant: 'neutral' },
	[GpuCardState.Quarantined]: { label: 'Needs attention', variant: 'error' },
	[GpuCardState.Unavailable]: { label: 'Unavailable', variant: 'warning' },
};

const NOT_RENTED_STATUS: GpuCardStatus = {
	label: 'Not rented out',
	variant: 'neutral',
};

const TESTING_STATUS: GpuCardStatus = {
	label: 'Being tested',
	variant: 'neutral',
};

const FINISHING_STATUS: GpuCardStatus = {
	label: 'Finishing',
	variant: 'warning',
};

const WAITING_FOR_IDLE_STATUS: GpuCardStatus = {
	label: 'Waiting for idle PC',
	variant: 'neutral',
};

const SHARED_GPU_RISK =
	"Customers' programs will use the GPU through your NVIDIA driver. They run in their own virtual machine and cannot see your files or screen, but a flaw in the driver or in Windows could let a program reach your PC. Keep Windows and the NVIDIA driver up to date.";

const DEDICATED_GPU_EFFECT =
	"Snapflow hands each rented GPU to a customer's virtual machine, so programs on this machine cannot use it. This starts when you restart the machine. A screen plugged into the GPU goes dark then, so plug it into the motherboard if the CPU has built-in graphics.";

const NO_DATA_CENTER =
	' The machine must not be in a data center, because NVIDIA does not allow GeForce cards there.';

const OFFER_PROBLEM_TEXT: Readonly<Record<GpuOfferProblem, string>> = {
	[GpuOfferProblem.UnsupportedModel]:
		'Snapflow does not support one of the GPUs, so the machine is offered without its GPUs. Desktop RTX 20, 30, 40 and 50 cards are supported.',
	[GpuOfferProblem.MixedModels]:
		'The GPUs are different models, so the machine is offered without its GPUs. All GPUs of a machine must be the same model.',
};

const ON_DEMAND_NOTE =
	'The work on this card is on-demand, so it runs until the customer ends it.';

const SCREEN_NOTE =
	'This card draws your screen, so it takes only interruptible work.';

export function gpuCardStatus(
	{
		state,
		stopped,
		workloadId,
		drawsScreen,
	}: Pick<MachineGpuCard, 'state' | 'stopped' | 'workloadId' | 'drawsScreen'>,
	{
		hostSettings,
		hostPresent,
	}: Pick<MachineFull, 'hostSettings' | 'hostPresent'>
): GpuCardStatus {
	const { rentGpu, rentGpuOnlyWhenIdle } = hostSettings;
	if (state === GpuCardState.Rented && !workloadId) return TESTING_STATUS;
	const offered = rentGpu && !stopped;
	if (state === GpuCardState.Rented && !offered) return FINISHING_STATUS;
	if (state === GpuCardState.Free && !offered) return NOT_RENTED_STATUS;
	if (state === GpuCardState.Unavailable && !offered) return NOT_RENTED_STATUS;
	if (
		state === GpuCardState.Free &&
		drawsScreen &&
		rentGpuOnlyWhenIdle &&
		hostPresent
	) {
		return WAITING_FOR_IDLE_STATUS;
	}
	return STATE_STATUS[state];
}

export function gpuCardTitle({
	gpuType,
	name,
}: Pick<MachineGpuCard, 'gpuType' | 'name'>): string {
	return gpuType ? gpuCardName(gpuType) : name;
}

export function gpuCardDescription(card: MachineGpuCard): string {
	const connection = GPU_CONNECTION_LABELS[card.connection];
	return card.memoryMiB > 0
		? `${mebibytesToGibibytes(card.memoryMiB)} GiB · ${connection}`
		: connection;
}

export function gpuCardNote({
	reason,
	drawsScreen,
	state,
	interruptible,
}: Pick<MachineGpuCard, 'reason' | 'drawsScreen' | 'state' | 'interruptible'>):
	| string
	| undefined {
	if (reason) return reason;
	if (state === GpuCardState.Rented && interruptible === false) {
		return ON_DEMAND_NOTE;
	}
	return drawsScreen ? SCREEN_NOTE : undefined;
}

export function gpuCardActions(
	{
		state,
		stopped,
		interruptible,
	}: Pick<MachineGpuCard, 'state' | 'stopped' | 'interruptible'>,
	rentGpu: boolean
): readonly GpuCardAction[] {
	const actions: GpuCardAction[] = [];
	if (rentGpu) {
		actions.push(stopped ? GpuCardAction.Rent : GpuCardAction.Finish);
	}
	if (state === GpuCardState.Rented && interruptible) {
		actions.push(GpuCardAction.StopNow);
	}
	return actions;
}

export function gpuCardActionLabel(
	action: GpuCardAction,
	{ workloadId }: Pick<MachineGpuCard, 'workloadId'>
): string {
	switch (action) {
		case GpuCardAction.Rent:
			return 'Start renting';
		case GpuCardAction.StopNow:
			return 'Stop now';
		case GpuCardAction.Finish:
			return workloadId ? 'Finish, then stop' : 'Stop renting';
	}
}

export function rentGpuCopy(cards: readonly MachineGpuCard[]): ConfirmCopy {
	const shared = cards.some(
		({ connection }) => connection === GpuConnection.Shared
	);
	return {
		title: 'Rent out your GPU?',
		text: (shared ? SHARED_GPU_RISK : DEDICATED_GPU_EFFECT) + NO_DATA_CENTER,
		confirmLabel: 'Rent my GPU',
	};
}

export function stopGpuNowCopy(card: MachineGpuCard): ConfirmCopy {
	return {
		title: 'Stop the work on this GPU?',
		text: [
			'The interruptible work on ',
			{ text: gpuCardTitle(card), bold: true },
			' gets a normal stop signal and ends. You earn for the time it ran. The GPU takes no new work until you start renting again.',
		],
		confirmLabel: 'Stop now',
	};
}

export function gpuOfferNotice({
	gpuOfferProblem,
}: Pick<MachineFull, 'gpuOfferProblem'>): string | null {
	return gpuOfferProblem ? OFFER_PROBLEM_TEXT[gpuOfferProblem] : null;
}
