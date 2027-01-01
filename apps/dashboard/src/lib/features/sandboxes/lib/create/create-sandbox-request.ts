/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateSandbox,
	PlacementKind,
	type PlacementRequest,
	type QuoteRequest,
	type Secret,
	type Volume,
	VolumeState,
	WorkloadMode,
} from '@snapflow/api-client';
import { MAXIMUM_SANDBOX_GPUS } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import {
	filledRows,
	type KeyValueEntry,
	keyValueRecord,
} from '#lib/components/form/key-value-rows.ts';
import { toSandboxEnvironment } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import { normalizeAllowList } from '#lib/features/sandboxes/lib/sandbox-network-policy.ts';
import { toSecretBindings } from '#lib/features/sandboxes/lib/sandbox-secrets.ts';
import {
	maxHourlyPriceMicroUsd,
	placementPreferences,
} from '#lib/features/workloads/lib/placement-form.ts';
import { toOptionalNumber } from '#lib/utils/format.ts';
import { type CreateSandboxValues, SOURCE } from './create-sandbox-schema.ts';

export function toCreateSandbox(
	value: CreateSandboxValues,
	secrets?: readonly Secret[],
	volumes?: readonly Volume[]
): CreateSandbox {
	return {
		mode: value.mode,
		capabilities:
			value.capabilities.length > 0 ? value.capabilities : undefined,
		name: value.name.trim() || undefined,
		...toEnvironmentChoice(value),
		...toSandboxSource(value),
		cpuClass: value.cpuClass,
		autoStopInterval: toOptionalNumber(value.autoStopInterval),
		autoArchiveInterval: toOptionalNumber(value.autoArchiveInterval),
		autoDeleteInterval:
			value.mode === WorkloadMode.Ephemeral
				? undefined
				: toOptionalNumber(value.autoDeleteInterval),
		env: toKeyValueRecord(value.environment),
		secretEnv: secrets
			? optionalList(toSecretBindings(value.secretBindings, secrets))
			: undefined,
		volumes: volumes ? toVolumeMounts(value.volumeMounts, volumes) : undefined,
		labels: toKeyValueRecord(value.labels),
		networkBlockAll: value.networkBlockAll || undefined,
		networkAllowList: normalizeAllowList(value.networkAllowList),
		domainAllowList: normalizeAllowList(value.domainAllowList),
		egressBandwidthBps: toOptionalNumber(value.egressBandwidthBps),
	};
}

export type CreateSandboxReferenceErrors = Partial<
	Record<
		keyof Pick<CreateSandboxValues, 'secretBindings' | 'volumeMounts'>,
		string
	>
>;

export function unresolvedReferences(
	value: CreateSandboxValues,
	secrets: readonly Secret[],
	volumes: readonly Volume[]
): CreateSandboxReferenceErrors {
	const errors: CreateSandboxReferenceErrors = {};
	const secretNames = new Set(secrets.map(({ name }) => name));
	const missingSecret = filledRows(value.secretBindings)
		.map((row) => row.value.trim())
		.find((name) => !secretNames.has(name));
	if (missingSecret !== undefined) {
		errors.secretBindings = `Secret ${missingSecret} was not found`;
	}
	const readyVolumes = new Set(
		volumes
			.filter((volume) => volume.state === VolumeState.Ready)
			.map(({ name }) => name)
	);
	const missingVolume = filledRows(value.volumeMounts)
		.map((row) => row.key.trim())
		.find((name) => !readyVolumes.has(name));
	if (missingVolume !== undefined) {
		errors.volumeMounts = `Volume ${missingVolume} is not ready`;
	}
	return errors;
}

function toEnvironmentChoice(
	value: CreateSandboxValues
): Pick<
	CreateSandbox,
	'environmentId' | 'joinEnvironmentNetwork' | 'placement'
> {
	const { environmentId, joinEnvironmentNetwork } = toSandboxEnvironment(value);
	return {
		environmentId: environmentId ?? undefined,
		joinEnvironmentNetwork: joinEnvironmentNetwork || undefined,
		placement: joinEnvironmentNetwork ? undefined : toPlacementRequest(value),
	};
}

function toSandboxSource(
	value: CreateSandboxValues
): Pick<
	CreateSandbox,
	'buildInfo' | 'cpu' | 'disk' | 'gpu' | 'gpuType' | 'memory' | 'snapshot'
> {
	if (value.source !== SOURCE.IMAGE) {
		return { snapshot: value.snapshot || undefined };
	}
	return {
		buildInfo: { dockerfileContent: `FROM ${value.image.trim()}` },
		cpu: toOptionalNumber(value.cpu),
		memory: toOptionalNumber(value.memoryGiB),
		disk: toOptionalNumber(value.diskGiB),
		gpu: value.gpu ? MAXIMUM_SANDBOX_GPUS : undefined,
		gpuType: value.gpu && value.gpuType ? [value.gpuType] : undefined,
	};
}

function toPlacementRequest(value: CreateSandboxValues): PlacementRequest {
	if (value.placementKind === PlacementKind.Pinned) {
		return {
			kind: PlacementKind.Pinned,
			machineId: value.machineId,
			wholeMachine: value.wholeMachine,
			interruptible: value.interruptible && !value.wholeMachine,
			maxHourlyPriceMicroUsd: value.wholeMachine
				? maxHourlyPriceMicroUsd(value.maxHourlyPriceUsd)
				: undefined,
		};
	}
	return {
		kind: PlacementKind.Flexible,
		category: value.placementCategory || undefined,
		...placementPreferences(value),
		locations: optionalList(value.locations),
	};
}

export function toSandboxQuoteRequest(
	sandbox: CreateSandbox,
	environmentMachineId: string | null
): QuoteRequest | null {
	const placement =
		sandbox.placement ??
		(environmentMachineId
			? { kind: PlacementKind.Pinned, machineId: environmentMachineId }
			: null);
	if (!placement) return null;
	return {
		placement,
		snapshot: sandbox.snapshot,
		cpu: sandbox.cpu,
		cpuClass: sandbox.cpuClass,
		memory: sandbox.memory,
		disk: sandbox.disk,
		gpu: sandbox.gpu,
		gpuType: sandbox.gpuType,
		capabilities: sandbox.capabilities,
		volumeIds: sandbox.volumes?.map(({ volumeId }) => volumeId),
	};
}

export function withAcceptedPrice(
	sandbox: CreateSandbox,
	priceCardId: string | undefined
): CreateSandbox {
	const { placement } = sandbox;
	if (placement?.kind !== PlacementKind.Pinned || !priceCardId) return sandbox;
	return {
		...sandbox,
		placement: { ...placement, expectedPriceCardId: priceCardId },
	};
}

function toVolumeMounts(
	rows: readonly KeyValueEntry[],
	volumes: readonly Volume[]
): CreateSandbox['volumes'] {
	const volumesByName = new Map(volumes.map((volume) => [volume.name, volume]));
	const mounts = filledRows(rows).map((row) => {
		const volumeName = row.key.trim();
		const volume = volumesByName.get(volumeName);
		if (!volume || volume.state !== VolumeState.Ready) {
			throw new Error(`Volume ${volumeName} is not ready`);
		}
		return {
			volumeId: volume.id,
			mountPath: row.value.trim(),
		};
	});
	return optionalList(mounts);
}

function optionalList<Item>(items: Item[]): Item[] | undefined {
	return items.length > 0 ? items : undefined;
}

function toKeyValueRecord(
	rows: readonly KeyValueEntry[]
): Record<string, string> | undefined {
	return filledRows(rows).length > 0 ? keyValueRecord(rows) : undefined;
}
