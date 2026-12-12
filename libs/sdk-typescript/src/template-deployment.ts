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

import {
	deleteTemplateDeployment,
	getSandbox,
	getTemplateDeployment,
	getTemplateDeploymentCredentials,
	retryTemplateDeployment,
	rollbackTemplateDeployment,
	type TemplateDeploymentCredential,
	type TemplateDeployment as TemplateDeploymentDto,
	TemplateDeploymentPhase,
	updateTemplateDeployment,
	upgradeTemplateDeployment,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import { waitForSandboxState } from './sandbox/state-wait.js';
import { Sandbox } from './sandbox.js';
import type {
	DeleteTemplateDeploymentOptions,
	TemplateWaitOptions,
	UpdateTemplateDeploymentParams,
	UpgradeTemplateDeploymentParams,
} from './template.types.js';
import { SnapflowTemplateDeploymentError } from './template-deployment-error.js';
import { type AbortOptions, abortableDelay } from './utils/async.js';
import { assertNonNegativeTimeout, toMilliseconds } from './utils/timeout.js';

export const DEFAULT_TEMPLATE_TIMEOUT_SECONDS = 600;
const TEMPLATE_PHASE_POLL_INTERVAL_MILLISECONDS = 2000;
const FAILED_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TemplateDeploymentPhase.Failed,
	TemplateDeploymentPhase.RespecFailed,
]);

export class TemplateDeployment {
	public id!: string;
	public organizationId!: string;
	public templateId!: string;
	public name!: string;
	public slug!: string;
	public versionKey!: string;
	public previousVersionKey!: TemplateDeploymentDto['previousVersionKey'];
	public deployableVersionKey!: TemplateDeploymentDto['deployableVersionKey'];
	public sandboxId!: string;
	public phase!: TemplateDeploymentPhase;
	public phaseChangedAt!: string;
	public address!: TemplateDeploymentDto['address'];
	public inputs!: TemplateDeploymentDto['inputs'];
	public env!: TemplateDeploymentDto['env'];
	public publicPorts!: TemplateDeploymentDto['publicPorts'];
	public outputs!: TemplateDeploymentDto['outputs'];
	public externalProbeAt!: TemplateDeploymentDto['externalProbeAt'];
	public externalProbeOk!: TemplateDeploymentDto['externalProbeOk'];
	public errorCode!: TemplateDeploymentDto['errorCode'];
	public errorReason!: TemplateDeploymentDto['errorReason'];
	public createdAt!: string;
	public updatedAt!: string;

	constructor(
		deployment: TemplateDeploymentDto,
		private readonly client: Client
	) {
		this.apply(deployment);
	}

	public async refresh(signal?: AbortSignal): Promise<void> {
		const response = await getTemplateDeployment({
			client: this.client,
			path: { deploymentId: this.id },
			signal,
		});
		this.apply(response.data);
	}

	public async waitUntil(
		phase: TemplateDeploymentPhase,
		{
			timeout = DEFAULT_TEMPLATE_TIMEOUT_SECONDS,
			signal,
		}: TemplateWaitOptions = {}
	): Promise<void> {
		assertNonNegativeTimeout(timeout);
		const describeTimeout = () =>
			`Template deployment ${this.id} did not become ${phase} within ${timeout} seconds; it is still ${this.phase}`;
		await waitForSandboxState({
			isPending: () => this.phase !== phase && !this.hasFailed(phase),
			awaitChange: (waitSeconds, requestSignal) =>
				this.awaitPhaseChange(waitSeconds, requestSignal),
			failureMessage: () => undefined,
			get timeoutMessage() {
				return describeTimeout();
			},
			currentState: () => undefined,
			timeoutSeconds: timeout,
			signal,
		});
		if (this.hasFailed(phase)) {
			throw new SnapflowTemplateDeploymentError({
				deploymentId: this.id,
				phase: this.phase,
				failure: this.errorCode,
				reason: this.errorReason,
			});
		}
	}

	public async credentials({
		signal,
	}: AbortOptions = {}): Promise<TemplateDeploymentCredential[]> {
		const response = await getTemplateDeploymentCredentials({
			client: this.client,
			path: { deploymentId: this.id },
			signal,
		});
		return response.data.credentials;
	}

	public async update(
		changes: UpdateTemplateDeploymentParams,
		{ signal }: AbortOptions = {}
	): Promise<void> {
		const response = await updateTemplateDeployment({
			client: this.client,
			path: { deploymentId: this.id },
			body: changes,
			signal,
		});
		this.apply(response.data);
	}

	public async upgrade(
		params: UpgradeTemplateDeploymentParams = {},
		{ signal }: AbortOptions = {}
	): Promise<void> {
		const response = await upgradeTemplateDeployment({
			client: this.client,
			path: { deploymentId: this.id },
			body: params,
			signal,
		});
		this.apply(response.data);
	}

	public async rollback({ signal }: AbortOptions = {}): Promise<void> {
		const response = await rollbackTemplateDeployment({
			client: this.client,
			path: { deploymentId: this.id },
			signal,
		});
		this.apply(response.data);
	}

	public async retry({ signal }: AbortOptions = {}): Promise<void> {
		const response = await retryTemplateDeployment({
			client: this.client,
			path: { deploymentId: this.id },
			signal,
		});
		this.apply(response.data);
	}

	public async delete({
		deleteData = false,
		signal,
	}: DeleteTemplateDeploymentOptions = {}): Promise<void> {
		const response = await deleteTemplateDeployment({
			client: this.client,
			path: { deploymentId: this.id },
			query: { deleteData: deleteData ? String(deleteData) : undefined },
			signal,
		});
		this.apply(response.data);
	}

	public async sandbox({ signal }: AbortOptions = {}): Promise<Sandbox> {
		const response = await getSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.sandboxId },
			signal,
		});
		return new Sandbox(response.data, this.client);
	}

	private hasFailed(awaited: TemplateDeploymentPhase): boolean {
		return this.phase !== awaited && FAILED_PHASES.has(this.phase);
	}

	private async awaitPhaseChange(
		waitSeconds: number,
		signal?: AbortSignal
	): Promise<void> {
		await abortableDelay(
			Math.min(
				TEMPLATE_PHASE_POLL_INTERVAL_MILLISECONDS,
				toMilliseconds(waitSeconds)
			),
			signal
		);
		await this.refresh(signal);
	}

	private apply(deployment: TemplateDeploymentDto): void {
		this.id = deployment.id;
		this.organizationId = deployment.organizationId;
		this.templateId = deployment.templateId;
		this.name = deployment.name;
		this.slug = deployment.slug;
		this.versionKey = deployment.versionKey;
		this.previousVersionKey = deployment.previousVersionKey;
		this.deployableVersionKey = deployment.deployableVersionKey;
		this.sandboxId = deployment.sandboxId;
		this.phase = deployment.phase;
		this.phaseChangedAt = deployment.phaseChangedAt;
		this.address = deployment.address;
		this.inputs = deployment.inputs;
		this.env = deployment.env;
		this.publicPorts = deployment.publicPorts;
		this.outputs = deployment.outputs;
		this.externalProbeAt = deployment.externalProbeAt;
		this.externalProbeOk = deployment.externalProbeOk;
		this.errorCode = deployment.errorCode;
		this.errorReason = deployment.errorReason;
		this.createdAt = deployment.createdAt;
		this.updatedAt = deployment.updatedAt;
	}
}
