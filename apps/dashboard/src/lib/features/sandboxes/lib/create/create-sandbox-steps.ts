/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PlacementKind } from '@snapflow/api-client';
import type { CreateSandboxValues } from './create-sandbox-schema.ts';

export const CreateSandboxStep = {
	Source: 'source',
	Basics: 'basics',
	Placement: 'placement',
	PlacementAny: 'placement-any',
	PlacementMachine: 'placement-machine',
	Lifecycle: 'lifecycle',
	Network: 'network',
	Data: 'data',
	Review: 'review',
} as const;

export type CreateSandboxStep =
	(typeof CreateSandboxStep)[keyof typeof CreateSandboxStep];

export type CreateSandboxFieldStep =
	| typeof CreateSandboxStep.Basics
	| typeof CreateSandboxStep.Placement
	| typeof CreateSandboxStep.PlacementAny
	| typeof CreateSandboxStep.PlacementMachine
	| typeof CreateSandboxStep.Lifecycle
	| typeof CreateSandboxStep.Network
	| typeof CreateSandboxStep.Data;

const FIELD_STEP_ORDER = [
	CreateSandboxStep.Basics,
	CreateSandboxStep.Placement,
	CreateSandboxStep.PlacementAny,
	CreateSandboxStep.PlacementMachine,
	CreateSandboxStep.Lifecycle,
	CreateSandboxStep.Network,
	CreateSandboxStep.Data,
] as const satisfies readonly CreateSandboxFieldStep[];

const PLACEMENT_FIELDS = ['maxHourlyPriceUsd', 'interruptible'] as const;
const PLACEMENT_FIELD_NAMES: ReadonlySet<string> = new Set(PLACEMENT_FIELDS);

const FIELD_STEPS = {
	name: CreateSandboxStep.Basics,
	projectId: CreateSandboxStep.Basics,
	environmentId: CreateSandboxStep.Basics,
	joinEnvironmentNetwork: CreateSandboxStep.Basics,
	source: CreateSandboxStep.Basics,
	snapshot: CreateSandboxStep.Basics,
	image: CreateSandboxStep.Basics,
	cpu: CreateSandboxStep.Basics,
	memoryGiB: CreateSandboxStep.Basics,
	diskGiB: CreateSandboxStep.Basics,
	gpu: CreateSandboxStep.Basics,
	gpuType: CreateSandboxStep.Basics,
	cpuClass: CreateSandboxStep.Basics,
	mode: CreateSandboxStep.Basics,
	placementKind: CreateSandboxStep.Placement,
	wholeMachine: CreateSandboxStep.PlacementMachine,
	machineId: CreateSandboxStep.PlacementMachine,
	locations: CreateSandboxStep.PlacementAny,
	minimumTier: CreateSandboxStep.PlacementAny,
	allowContainerIsolation: CreateSandboxStep.PlacementAny,
	placementCategory: CreateSandboxStep.PlacementAny,
	autoStopInterval: CreateSandboxStep.Lifecycle,
	autoArchiveInterval: CreateSandboxStep.Lifecycle,
	autoDeleteInterval: CreateSandboxStep.Lifecycle,
	capabilities: CreateSandboxStep.Lifecycle,
	networkBlockAll: CreateSandboxStep.Network,
	networkAllowList: CreateSandboxStep.Network,
	domainAllowList: CreateSandboxStep.Network,
	egressBandwidthBps: CreateSandboxStep.Network,
	environment: CreateSandboxStep.Data,
	secretBindings: CreateSandboxStep.Data,
	volumeMounts: CreateSandboxStep.Data,
	labels: CreateSandboxStep.Data,
} as const satisfies Record<
	Exclude<keyof CreateSandboxValues, (typeof PLACEMENT_FIELDS)[number]>,
	CreateSandboxFieldStep
>;

const CREATE_SANDBOX_BACK_STEPS = {
	[CreateSandboxStep.Basics]: CreateSandboxStep.Source,
	[CreateSandboxStep.Placement]: CreateSandboxStep.Basics,
	[CreateSandboxStep.PlacementAny]: CreateSandboxStep.Placement,
	[CreateSandboxStep.PlacementMachine]: CreateSandboxStep.Placement,
	[CreateSandboxStep.Lifecycle]: CreateSandboxStep.Basics,
	[CreateSandboxStep.Network]: CreateSandboxStep.Basics,
	[CreateSandboxStep.Data]: CreateSandboxStep.Basics,
	[CreateSandboxStep.Review]: CreateSandboxStep.Basics,
} as const satisfies Record<
	Exclude<CreateSandboxStep, typeof CreateSandboxStep.Source>,
	CreateSandboxStep
>;

type CreateSandboxBackStep = keyof typeof CREATE_SANDBOX_BACK_STEPS;

function hasBackStep(step: CreateSandboxStep): step is CreateSandboxBackStep {
	return Object.hasOwn(CREATE_SANDBOX_BACK_STEPS, step);
}

export function previousStep(
	step: CreateSandboxStep
): CreateSandboxStep | null {
	return hasBackStep(step) ? CREATE_SANDBOX_BACK_STEPS[step] : null;
}

function hasFieldStep(field: string): field is keyof typeof FIELD_STEPS {
	return Object.hasOwn(FIELD_STEPS, field);
}

function fieldStep(
	field: string,
	placementKind: PlacementKind
): CreateSandboxFieldStep | null {
	if (PLACEMENT_FIELD_NAMES.has(field)) {
		return placementKind === PlacementKind.Pinned
			? CreateSandboxStep.PlacementMachine
			: CreateSandboxStep.PlacementAny;
	}
	return hasFieldStep(field) ? FIELD_STEPS[field] : null;
}

export function firstStepWithError(
	fields: readonly string[],
	placementKind: PlacementKind
): CreateSandboxFieldStep | null {
	const steps = new Set(fields.map((field) => fieldStep(field, placementKind)));
	return FIELD_STEP_ORDER.find((step) => steps.has(step)) ?? null;
}
