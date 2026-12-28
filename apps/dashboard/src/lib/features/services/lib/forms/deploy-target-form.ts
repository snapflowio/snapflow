/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DeployTarget, type Service } from '@snapflow/api-client';
import * as z from 'zod';
import type { ChipRadioCard } from '#lib/components/ui/chip/chip-radio-cards.svelte';
import type { ServiceSettingsChange } from '#lib/features/services/lib/service-settings.ts';
import {
	INVALID_PRICE_MESSAGE,
	isMaxHourlyPrice,
	MACHINE_REQUIRED_MESSAGE,
	placementPreferenceFields,
	placementPreferences,
	placementPreferenceValues,
} from '#lib/features/workloads/lib/placement-form.ts';

export const INHERITED_TARGET = 'environment';

const targetSchema = z.enum([
	INHERITED_TARGET,
	DeployTarget.Auto,
	DeployTarget.Machine,
]);
export type DeployTargetChoice = z.output<typeof targetSchema>;

export const TARGET_CARDS: readonly ChipRadioCard<DeployTargetChoice>[] = [
	{
		value: INHERITED_TARGET,
		title: 'Environment default',
		meta: 'Run next to the other services of the environment',
	},
	{
		value: DeployTarget.Auto,
		title: 'Automatic',
		meta: 'Pick the nearest machine that fits, with your own preferences',
	},
	{
		value: DeployTarget.Machine,
		title: 'Specific machine',
		meta: 'Always run on the machine you choose',
	},
];

export const deployTargetFormSchema = z
	.object({
		target: targetSchema,
		machineId: z.string(),
		...placementPreferenceFields,
		maxHourlyPriceUsd: z.string(),
	})
	.refine(
		({ target, machineId }) =>
			target !== DeployTarget.Machine || machineId !== '',
		{ path: ['machineId'], message: MACHINE_REQUIRED_MESSAGE }
	)
	.refine(
		({ target, maxHourlyPriceUsd }) =>
			target !== DeployTarget.Auto || isMaxHourlyPrice(maxHourlyPriceUsd),
		{ path: ['maxHourlyPriceUsd'], message: INVALID_PRICE_MESSAGE }
	);

export type DeployTargetValues = z.output<typeof deployTargetFormSchema>;

export function deployTargetValues(service: Service): DeployTargetValues {
	return {
		target: service.deployTargetOverride ?? INHERITED_TARGET,
		machineId:
			service.deployTargetOverride === DeployTarget.Machine
				? (service.machineId ?? '')
				: '',
		...placementPreferenceValues(service.placementOverride),
	};
}

export function deployTargetChange(
	value: DeployTargetValues
): ServiceSettingsChange {
	switch (value.target) {
		case INHERITED_TARGET:
			return { deployTargetOverride: null, placementOverride: null };
		case DeployTarget.Machine:
			return {
				deployTargetOverride: value.target,
				machineId: value.machineId,
				placementOverride: null,
			};
		case DeployTarget.Auto:
			return {
				deployTargetOverride: value.target,
				placementOverride: placementPreferences(value),
			};
	}
}
