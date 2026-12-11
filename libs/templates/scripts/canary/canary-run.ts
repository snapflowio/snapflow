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

import { posix } from 'node:path';
import {
	adminRecordTemplateVerification,
	deleteTemplateDeployment,
	updateTemplateDeployment,
} from '@snapflow/api-client';
import { DEFAULT_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/sandbox/constants/workload.constants';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateInputValues } from '@snapflow/schemas/template/schemas/template-requests.schema';
import type { Sandbox } from '@snapflow/sdk';
import {
	CANARY_COMMAND_SUCCESS_EXIT_CODE,
	CANARY_COMMAND_TIMEOUT_SECONDS,
	CANARY_DELETE_ALLOWANCE_SECONDS,
	CANARY_MARKER_FALLBACK_DIRECTORY,
	CANARY_MARKER_FILE,
	CANARY_PROVISIONING_ALLOWANCE_SECONDS,
	CANARY_STOP_ALLOWANCE_SECONDS,
} from './canary.constants.js';
import type { CanaryContext, CanaryVersion } from './canary.types.js';
import { deployCanaryVersion } from './canary-deploy.js';
import {
	readinessTimeoutSeconds,
	waitForDeletedDeployment,
	waitForReadyDeployment,
	waitForStoppedDeployment,
} from './canary-wait.js';

const DELETE_DATA = 'true';

const UNCHANGED_INPUTS: TemplateInputValues = {};

interface CanaryMarker {
	readonly path: string;
	readonly value: string;
	readonly onVolume: boolean;
}

function shellQuote(value: string): string {
	return `'${value.replaceAll("'", `'\\''`)}'`;
}

function canaryMarker(
	context: CanaryContext,
	{ manifest, versionKey }: CanaryVersion
): CanaryMarker {
	const volume = manifest.volumes[0];
	return {
		path: posix.join(
			volume?.mountPath ?? CANARY_MARKER_FALLBACK_DIRECTORY,
			CANARY_MARKER_FILE
		),
		value: `${context.runId}-${versionKey}`,
		onVolume: volume !== undefined,
	};
}

async function execute(sandbox: Sandbox, command: string): Promise<string> {
	const response = await sandbox.process.executeCommand(
		command,
		undefined,
		undefined,
		CANARY_COMMAND_TIMEOUT_SECONDS
	);
	if (response.exitCode !== CANARY_COMMAND_SUCCESS_EXIT_CODE) {
		throw new Error(
			`"${command}" exited with ${response.exitCode}: ${response.stderr || response.stdout}`
		);
	}
	return response.stdout;
}

async function writeMarker(
	sandbox: Sandbox,
	marker: CanaryMarker
): Promise<void> {
	await execute(
		sandbox,
		`sh -c ${shellQuote(`printf %s ${shellQuote(marker.value)} > ${shellQuote(marker.path)} && sync`)}`
	);
}

async function assertMarker(
	sandbox: Sandbox,
	marker: CanaryMarker,
	after: string
): Promise<void> {
	const found = await execute(sandbox, `cat ${shellQuote(marker.path)}`);
	if (found !== marker.value) {
		throw new Error(
			`The marker did not survive ${after}: expected "${marker.value}", found "${found}"`
		);
	}
}

function stopTimeoutSeconds(manifest: TemplateManifest): number {
	const { stopGracePeriodSeconds, preStop } = manifest.workload;
	return (
		(stopGracePeriodSeconds ?? DEFAULT_WORKLOAD_STOP_GRACE_SECONDS) +
		(preStop?.timeoutSeconds ?? 0) +
		CANARY_STOP_ALLOWANCE_SECONDS
	);
}

async function restartGracefully(
	context: CanaryContext,
	version: CanaryVersion,
	deploymentId: string,
	sandbox: Sandbox
): Promise<void> {
	const { client } = context;
	const stopTimeout = stopTimeoutSeconds(version.manifest);
	await sandbox.stop({ timeout: stopTimeout });
	await waitForStoppedDeployment(client, deploymentId, stopTimeout);
	await sandbox.start({ timeout: CANARY_PROVISIONING_ALLOWANCE_SECONDS });
	await waitForReadyDeployment(
		client,
		deploymentId,
		readinessTimeoutSeconds(version.manifest)
	);
}

async function respecWithUnchangedInputs(
	context: CanaryContext,
	version: CanaryVersion,
	deploymentId: string
): Promise<void> {
	const { client } = context;
	await updateTemplateDeployment({
		client,
		path: { deploymentId },
		body: { inputs: UNCHANGED_INPUTS },
	});
	await waitForReadyDeployment(
		client,
		deploymentId,
		stopTimeoutSeconds(version.manifest) +
			readinessTimeoutSeconds(version.manifest)
	);
}

async function exerciseDeployment(
	context: CanaryContext,
	version: CanaryVersion,
	deploymentId: string
): Promise<void> {
	const ready = await waitForReadyDeployment(
		context.client,
		deploymentId,
		readinessTimeoutSeconds(version.manifest)
	);
	const currentSandbox = () => context.snapflow.get(ready.sandboxId);
	const marker = canaryMarker(context, version);
	await writeMarker(await currentSandbox(), marker);

	await restartGracefully(
		context,
		version,
		deploymentId,
		await currentSandbox()
	);
	await assertMarker(
		await currentSandbox(),
		marker,
		'a graceful stop and start'
	);

	await respecWithUnchangedInputs(context, version, deploymentId);
	if (marker.onVolume) {
		await assertMarker(
			await currentSandbox(),
			marker,
			'a re-spec with unchanged inputs'
		);
	}
}

async function deleteDeployment(
	context: CanaryContext,
	version: CanaryVersion,
	deploymentId: string
): Promise<void> {
	await deleteTemplateDeployment({
		client: context.client,
		path: { deploymentId },
		query: { deleteData: DELETE_DATA },
	});
	await waitForDeletedDeployment(
		context.client,
		deploymentId,
		stopTimeoutSeconds(version.manifest) + CANARY_DELETE_ALLOWANCE_SECONDS
	);
}

export async function verifyTemplateVersion(
	context: CanaryContext,
	version: CanaryVersion
): Promise<void> {
	const deployment = await deployCanaryVersion(context, version);
	let failure: unknown;
	try {
		await exerciseDeployment(context, version, deployment.id);
	} catch (error) {
		failure = error;
	}
	try {
		await deleteDeployment(context, version, deployment.id);
	} catch (deleteError) {
		throw failure === undefined
			? deleteError
			: new AggregateError(
					[failure, deleteError],
					`The canary failed and deleting deployment ${deployment.id} failed too`
				);
	}
	if (failure !== undefined) throw failure;
	await adminRecordTemplateVerification({
		client: context.client,
		path: { templateId: version.templateId, versionKey: version.versionKey },
		body: { runId: context.runId },
	});
}
