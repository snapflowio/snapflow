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
	SandboxMode,
	type SandboxPlacementRequest,
	type SandboxQuoteRequest,
	type Secret,
	type Volume,
	VolumeState,
} from '@snapflow/api-client';
import { MAXIMUM_SANDBOX_GPUS } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import {
	filledRows,
	type KeyValueEntry,
	keyValueRecord,
} from '#lib/components/form/key-value-rows.ts';
import { normalizeAllowList } from '#lib/features/sandboxes/lib/sandbox-network-policy.ts';
import { toOptionalNumber } from '#lib/utils/format.ts';
import { usdInputToMicroUsd } from '#lib/utils/usd.ts';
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
		placement: toPlacementRequest(value),
		...toSandboxSource(value),
		autoStopInterval: toOptionalNumber(value.autoStopInterval),
		autoArchiveInterval: toOptionalNumber(value.autoArchiveInterval),
		autoDeleteInterval:
			value.mode === SandboxMode.Ephemeral
				? undefined
				: toOptionalNumber(value.autoDeleteInterval),
		env: toKeyValueRecord(value.environment),
		secretEnv: secrets
			? toSecretBindings(value.secretBindings, secrets)
			: undefined,
		volumes: volumes ? toVolumeMounts(value.volumeMounts, volumes) : undefined,
		labels: toKeyValueRecord(value.labels),
		networkBlockAll: value.networkBlockAll || undefined,
		networkAllowList: normalizeAllowList(value.networkAllowList),
		domainAllowList: normalizeAllowList(value.domainAllowList),
		egressBandwidthBps: toOptionalNumber(value.egressBandwidthBps),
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
	const gpuType = value.gpu && value.gpuType ? value.gpuType : null;
	return {
		buildInfo: { dockerfileContent: `FROM ${value.image.trim()}` },
		cpu: toOptionalNumber(value.cpu),
		memory: toOptionalNumber(value.memory),
		disk: toOptionalNumber(value.disk),
		gpu: value.gpu ? MAXIMUM_SANDBOX_GPUS : undefined,
		gpuType: gpuType ? [gpuType] : undefined,
	};
}

type PlacementValues = Pick<
	CreateSandboxValues,
	| 'machineId'
	| 'maxHourlyPriceUsd'
	| 'minimumTier'
	| 'placementCategory'
	| 'placementKind'
	| 'locations'
	| 'ownMachinesOnly'
	| 'interruptible'
	| 'wholeMachine'
>;

function toPlacementRequest(value: PlacementValues): SandboxPlacementRequest {
	const maxHourlyPriceMicroUsd =
		usdInputToMicroUsd(value.maxHourlyPriceUsd) ?? undefined;
	if (value.placementKind === PlacementKind.Pinned) {
		return {
			kind: PlacementKind.Pinned,
			machineId: value.machineId.trim(),
			wholeMachine: value.wholeMachine || undefined,
			maxHourlyPriceMicroUsd: value.wholeMachine
				? maxHourlyPriceMicroUsd
				: undefined,
		};
	}
	return {
		kind: PlacementKind.Flexible,
		category: value.placementCategory || undefined,
		locations: value.locations.length > 0 ? value.locations : undefined,
		ownMachinesOnly: value.ownMachinesOnly || undefined,
		interruptible: value.interruptible || undefined,
		minimumTier: value.minimumTier || undefined,
		maxHourlyPriceMicroUsd,
	};
}

export function toSandboxQuoteRequest(
	sandbox: CreateSandbox
): SandboxQuoteRequest | null {
	if (!sandbox.placement) return null;
	return {
		placement: sandbox.placement,
		snapshot: sandbox.snapshot,
		cpu: sandbox.cpu,
		memory: sandbox.memory,
		disk: sandbox.disk,
		gpu: sandbox.gpu,
		gpuType: sandbox.gpuType,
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
	const mounts = filledRows(rows);
	if (mounts.length === 0) return undefined;
	const volumesByName = new Map(volumes.map((volume) => [volume.name, volume]));
	return mounts.map((row) => {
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
}

function toSecretBindings(
	rows: readonly KeyValueEntry[],
	secrets: readonly Secret[]
): CreateSandbox['secretEnv'] {
	const bindings = filledRows(rows);
	if (bindings.length === 0) return undefined;
	const secretsByName = new Map(secrets.map((secret) => [secret.name, secret]));
	return bindings.map((row) => {
		const name = row.key.trim();
		const secretName = row.value.trim();
		const secret = secretsByName.get(secretName);
		if (!secret) throw new Error(`Secret ${secretName} was not found`);
		return { name, secretId: secret.id, version: secret.currentVersion };
	});
}

function toKeyValueRecord(
	rows: readonly KeyValueEntry[]
): Record<string, string> | undefined {
	return filledRows(rows).length > 0 ? keyValueRecord(rows) : undefined;
}
