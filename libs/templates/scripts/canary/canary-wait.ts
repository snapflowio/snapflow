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

import { setTimeout as sleep } from 'node:timers/promises';
import {
	ApiErrorCode,
	getTemplateDeployment,
	type TemplateDeployment,
	TemplateDeploymentPhase,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import {
	CANARY_DEFAULT_START_GRACE_SECONDS,
	CANARY_MILLISECONDS_PER_SECOND,
	CANARY_PHASE_POLL_INTERVAL_MILLISECONDS,
	CANARY_PROVISIONING_ALLOWANCE_SECONDS,
} from './canary.constants.js';

const FAILED_PHASES = new Set<TemplateDeploymentPhase>([
	TemplateDeploymentPhase.Failed,
	TemplateDeploymentPhase.RespecFailed,
]);

interface DeploymentExpectation {
	readonly description: string;
	readonly isMet: (deployment: TemplateDeployment) => boolean;
}

const READY: DeploymentExpectation = {
	description: 'ready with a passing external probe',
	isMet: (deployment) =>
		deployment.phase === TemplateDeploymentPhase.Ready &&
		deployment.externalProbeOk === true,
};

const STOPPED: DeploymentExpectation = {
	description: 'stopped',
	isMet: (deployment) => deployment.phase === TemplateDeploymentPhase.Stopped,
};

export function readinessTimeoutSeconds(manifest: TemplateManifest): number {
	return (
		CANARY_PROVISIONING_ALLOWANCE_SECONDS +
		(manifest.workload.readiness?.startGraceSeconds ??
			CANARY_DEFAULT_START_GRACE_SECONDS)
	);
}

export function describeDeployment(deployment: TemplateDeployment): string {
	const reason = [deployment.errorCode, deployment.errorReason]
		.filter(Boolean)
		.join(': ');
	return reason
		? `phase ${deployment.phase} (${reason})`
		: `phase ${deployment.phase}`;
}

async function waitForDeployment(
	client: Client,
	deploymentId: string,
	timeoutSeconds: number,
	expectation: DeploymentExpectation
): Promise<TemplateDeployment> {
	const deadline = Date.now() + timeoutSeconds * CANARY_MILLISECONDS_PER_SECOND;
	for (;;) {
		const { data: deployment } = await getTemplateDeployment({
			client,
			path: { deploymentId },
		});
		if (expectation.isMet(deployment)) return deployment;
		if (FAILED_PHASES.has(deployment.phase)) {
			throw new Error(
				`Deployment ${deploymentId} ${describeDeployment(deployment)}`
			);
		}
		if (Date.now() >= deadline) {
			throw new Error(
				`Deployment ${deploymentId} was not ${expectation.description} within ${timeoutSeconds} s; last ${describeDeployment(deployment)}`
			);
		}
		await sleep(CANARY_PHASE_POLL_INTERVAL_MILLISECONDS);
	}
}

export function waitForReadyDeployment(
	client: Client,
	deploymentId: string,
	timeoutSeconds: number
): Promise<TemplateDeployment> {
	return waitForDeployment(client, deploymentId, timeoutSeconds, READY);
}

export function waitForStoppedDeployment(
	client: Client,
	deploymentId: string,
	timeoutSeconds: number
): Promise<TemplateDeployment> {
	return waitForDeployment(client, deploymentId, timeoutSeconds, STOPPED);
}

export async function waitForDeletedDeployment(
	client: Client,
	deploymentId: string,
	timeoutSeconds: number
): Promise<void> {
	const deadline = Date.now() + timeoutSeconds * CANARY_MILLISECONDS_PER_SECOND;
	for (;;) {
		const result = await getTemplateDeployment({
			client,
			throwOnError: false,
			path: { deploymentId },
		});
		if (result.error !== undefined) {
			if (result.error.code === ApiErrorCode.TemplateDeploymentNotFound) {
				return;
			}
			throw new Error(
				`Reading deployment ${deploymentId} failed with ${result.error.code}: ${result.error.message}`
			);
		}
		if (FAILED_PHASES.has(result.data.phase)) {
			throw new Error(
				`Deleting deployment ${deploymentId} stopped at ${describeDeployment(result.data)}`
			);
		}
		if (Date.now() >= deadline) {
			throw new Error(
				`Deployment ${deploymentId} was not deleted within ${timeoutSeconds} s; last ${describeDeployment(result.data)}`
			);
		}
		await sleep(CANARY_PHASE_POLL_INTERVAL_MILLISECONDS);
	}
}
