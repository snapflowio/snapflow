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
	type CreateSandboxSnapshot,
	createBackup,
	createSandboxSnapshot,
	type ForkSandbox,
	forkSandbox,
	type GetSandboxForksData,
	getSandbox,
	getSandboxAncestors,
	getSandboxForks,
	WorkloadState,
} from '@snapflow/api-client';
import { getUserHomeDir, getWorkDir } from '@snapflow/toolbox-api-client';
import { ComputerUse } from '../computer-use/computer-use';
import { createDesktopLink } from '../computer-use/desktop-link';
import {
	type ApiContext,
	idempotencyHeaders,
	type ListQueryOf,
	type RequestOptions,
	sendRequest,
} from '../core/api-resource';
import { type IdResolver, idOrName, knownId, memoized } from '../core/scope';
import { EdgeToolboxSession } from '../edge/edge-toolbox-session';
import { SnapflowNotFoundError } from '../errors/snapflow-error';
import { FileSystem } from '../file-system/file-system';
import { Process } from '../process/process';
import { PtySession, PtySessions } from '../process/pty';
import { CodeInterpreter } from '../toolbox/code-interpreter';
import { Git } from '../toolbox/git';
import { Ports } from '../toolbox/ports';
import { requestSignal } from '../utils/http';
import {
	assertNonNegativeTimeout,
	DEFAULT_SANDBOX_TIMEOUT_SECONDS,
	Deadline,
} from '../utils/timeout';
import { SandboxDomains } from './sandbox-domains';
import { SandboxExposure, SandboxExposures } from './sandbox-exposures';
import { SandboxLifecycle } from './sandbox-lifecycle';
import {
	type SandboxInfo,
	SandboxObservation,
	type WaitOptions,
} from './sandbox-observation';
import { CODE_TOOLBOX_LANGUAGE_LABEL } from './sandbox-params';
import { SandboxPreview } from './sandbox-previews';
import { SandboxSecretBindings } from './sandbox-secret-bindings';
import { SandboxSshGrant, SandboxSshGrants } from './sandbox-ssh';

export interface SandboxForkOptions
	extends ForkSandbox,
		WaitOptions,
		Pick<RequestOptions, 'idempotencyKey'> {}

export interface SandboxSnapshotOptions
	extends WaitOptions,
		Pick<RequestOptions, 'idempotencyKey'> {}

export function sandboxByName(context: ApiContext, nameOrId: string): Sandbox {
	return new Sandbox(
		context,
		idOrName(
			nameOrId,
			async (name) =>
				(
					await sendRequest(context, getSandbox, {
						path: { sandboxIdOrName: name },
					})
				).id
		)
	);
}

export async function startedSandbox(
	context: ApiContext,
	info: SandboxInfo,
	options: WaitOptions
): Promise<Sandbox> {
	if (info.state !== WorkloadState.Started) {
		await new SandboxObservation(context, info).untilStarted(options);
	}
	return new Sandbox(context, knownId(info.id), info);
}

export class Sandbox extends SandboxLifecycle implements AsyncDisposable {
	public readonly fs: FileSystem;
	public readonly git: Git;
	public readonly process: Process;
	public readonly ptys: PtySessions;
	public readonly computerUse: ComputerUse;
	public readonly codeInterpreter: CodeInterpreter;
	public readonly ports: Ports;
	public readonly exposures: SandboxExposures;
	public readonly domains: SandboxDomains;
	public readonly sshGrants: SandboxSshGrants;
	public readonly secretBindings: SandboxSecretBindings;

	private readonly toolbox: EdgeToolboxSession;

	constructor(context: ApiContext, scopeId: IdResolver, seed?: SandboxInfo) {
		super(context, scopeId);
		const labels = memoized(async () => (seed ?? (await this.get())).labels);
		this.toolbox = new EdgeToolboxSession(scopeId, context);
		this.fs = new FileSystem(this.toolbox);
		this.git = new Git(this.toolbox.client);
		this.process = new Process(
			this.toolbox,
			async () => (await labels())[CODE_TOOLBOX_LANGUAGE_LABEL]
		);
		this.ptys = new PtySessions(this.toolbox);
		this.computerUse = new ComputerUse(this.toolbox.client, async (options) =>
			createDesktopLink(context, await scopeId(options), options)
		);
		this.codeInterpreter = new CodeInterpreter(this.toolbox);
		this.ports = new Ports(this.toolbox.client);
		this.exposures = new SandboxExposures(context, scopeId);
		this.domains = new SandboxDomains(context, scopeId);
		this.sshGrants = new SandboxSshGrants(context, scopeId);
		this.secretBindings = new SandboxSecretBindings(context, scopeId);
	}

	protected invalidateToolboxSession(): void {
		this.toolbox.invalidate();
	}

	exposure(exposureId: string): SandboxExposure {
		return new SandboxExposure(this.context, this.scopeId, exposureId);
	}

	sshGrant(grantId: string): SandboxSshGrant {
		return new SandboxSshGrant(this.context, this.scopeId, grantId);
	}

	preview(port: number): SandboxPreview {
		return new SandboxPreview(this.context, this.scopeId, port);
	}

	pty(sessionId: string): PtySession {
		return new PtySession(this.toolbox, sessionId);
	}

	async userHomeDir(): Promise<string | undefined> {
		const { data } = await getUserHomeDir({
			client: await this.toolbox.client(),
		});
		return data.dir;
	}

	async workDir(): Promise<string | undefined> {
		const { data } = await getWorkDir({ client: await this.toolbox.client() });
		return data.dir;
	}

	async fork({
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal,
		idempotencyKey,
		...body
	}: SandboxForkOptions = {}): Promise<Sandbox> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const forked = await this.request(
			forkSandbox,
			{
				path: { sandboxIdOrName: await this.scopeId({ timeout, signal }) },
				headers: idempotencyHeaders({ idempotencyKey }),
				body,
			},
			{ signal: requestSignal(timeout, signal) }
		);
		return startedSandbox(this.context, forked, {
			timeout: deadline.remainingTimeoutSeconds(),
			signal,
		});
	}

	async snapshot(
		body: CreateSandboxSnapshot,
		{
			timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
			signal,
			idempotencyKey,
		}: SandboxSnapshotOptions = {}
	): Promise<SandboxInfo> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const snapshotting = await this.request(
			createSandboxSnapshot,
			{
				path: { sandboxIdOrName: await this.scopeId({ timeout, signal }) },
				headers: idempotencyHeaders({ idempotencyKey }),
				body,
			},
			{ signal: requestSignal(timeout, signal) }
		);
		return this.observe(snapshotting).transition({
			pendingState: WorkloadState.Snapshotting,
			failure: ({ id, state, errorReason }) =>
				state === WorkloadState.Error
					? `Snapshot ${body.name} of sandbox ${id} failed: ${errorReason}`
					: undefined,
			timeoutMessage: `Sandbox ${snapshotting.id} did not finish the snapshot within ${timeout} seconds`,
			timeoutSeconds: deadline.remainingTimeoutSeconds(),
			signal,
		});
	}

	async backup(options?: RequestOptions) {
		return this.request(
			createBackup,
			{
				path: { sandboxIdOrName: await this.scopeId(options) },
				headers: idempotencyHeaders(options),
			},
			options
		);
	}

	forks(
		query: ListQueryOf<GetSandboxForksData> = {},
		options?: RequestOptions
	) {
		return this.paginate(async (cursor) =>
			this.request(
				getSandboxForks,
				{
					path: { sandboxIdOrName: await this.scopeId(options) },
					query: { ...query, cursor },
				},
				options
			)
		);
	}

	async ancestors(options?: RequestOptions) {
		return this.request(
			getSandboxAncestors,
			{ path: { sandboxIdOrName: await this.scopeId(options) } },
			options
		);
	}

	async [Symbol.asyncDispose](): Promise<void> {
		if (this.deleted) return;
		try {
			await this.delete();
		} catch (error) {
			if (!(error instanceof SnapflowNotFoundError)) throw error;
		}
	}
}
