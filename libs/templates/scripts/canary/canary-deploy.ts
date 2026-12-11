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

import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import {
	ApiErrorCode,
	type DeployTemplate,
	deployTemplate,
	PlacementKind,
	SnapshotState,
	type TemplateDeployment,
} from '@snapflow/api-client';
import {
	CANARY_DEPLOYMENT_NAME_PREFIX,
	CANARY_MILLISECONDS_PER_SECOND,
	CANARY_SNAPSHOT_IMPORT_ALLOWANCE_SECONDS,
	CANARY_SNAPSHOT_POLL_INTERVAL_MILLISECONDS,
	IDEMPOTENCY_KEY_HEADER,
	RETRY_AFTER_HEADER,
} from './canary.constants.js';
import type { CanaryContext, CanaryVersion } from './canary.types.js';
import {
	canaryInputValues,
	canaryLicenceAcceptances,
} from './canary-inputs.js';

const FAILED_SNAPSHOT_STATES = new Set<SnapshotState>([
	SnapshotState.Error,
	SnapshotState.BuildFailed,
]);

const RETRYABLE_DEPLOY_ERRORS = new Set<string>([
	ApiErrorCode.SnapshotNotReady,
	ApiErrorCode.ServiceUnavailable,
	ApiErrorCode.RateLimited,
]);

function assertSnapshotImportable({
	snapshotName,
	snapshotState,
}: CanaryVersion): void {
	if (snapshotState !== null && FAILED_SNAPSHOT_STATES.has(snapshotState)) {
		throw new Error(
			`Snapshot ${snapshotName} is ${snapshotState}; the image cannot be imported`
		);
	}
}

function retryDelayMilliseconds(retryAfter: string | null | undefined): number {
	if (retryAfter) {
		const seconds = Number(retryAfter);
		if (Number.isFinite(seconds) && seconds >= 0) {
			return seconds * CANARY_MILLISECONDS_PER_SECOND;
		}
		const at = Date.parse(retryAfter);
		if (!Number.isNaN(at)) return Math.max(0, at - Date.now());
	}
	return CANARY_SNAPSHOT_POLL_INTERVAL_MILLISECONDS;
}

function deployRequest(
	context: CanaryContext,
	{ templateId, versionKey, manifest }: CanaryVersion
): DeployTemplate {
	return {
		name: `${CANARY_DEPLOYMENT_NAME_PREFIX}${templateId}`,
		versionKey,
		inputs: canaryInputValues(manifest, context.gpu),
		acceptLicences: canaryLicenceAcceptances(manifest),
		resources: {
			cpu: manifest.resources.cpu.minimum,
			memoryGiB: manifest.resources.memoryGiB.minimum,
			diskGiB: manifest.resources.diskGiB.minimum,
		},
		volumes: Object.fromEntries(
			manifest.volumes.map((volume) => [
				volume.name,
				{ sizeGiB: volume.sizeGiB.minimum },
			])
		),
		placement: { kind: PlacementKind.Flexible, ownMachinesOnly: true },
	};
}

export async function deployCanaryVersion(
	context: CanaryContext,
	version: CanaryVersion
): Promise<TemplateDeployment> {
	assertSnapshotImportable(version);
	const body = deployRequest(context, version);
	const deadline =
		Date.now() +
		CANARY_SNAPSHOT_IMPORT_ALLOWANCE_SECONDS * CANARY_MILLISECONDS_PER_SECOND;
	for (;;) {
		const result = await deployTemplate({
			client: context.client,
			throwOnError: false,
			path: { templateId: version.templateId },
			headers: { [IDEMPOTENCY_KEY_HEADER]: randomUUID() },
			body,
		});
		if (result.error === undefined) return result.data;
		const { code, message } = result.error;
		if (!RETRYABLE_DEPLOY_ERRORS.has(code)) {
			throw new Error(
				`Deploying ${version.templateId} ${version.versionKey} failed with ${result.response?.status ?? 'no response'} ${code}: ${message}`
			);
		}
		const delay = retryDelayMilliseconds(
			result.response?.headers.get(RETRY_AFTER_HEADER)
		);
		if (Date.now() + delay > deadline) {
			throw new Error(
				`Deploying ${version.templateId} ${version.versionKey} was not accepted within ${CANARY_SNAPSHOT_IMPORT_ALLOWANCE_SECONDS} s: ${code}: ${message}`
			);
		}
		await sleep(delay);
	}
}
