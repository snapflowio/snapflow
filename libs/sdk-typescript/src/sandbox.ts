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
	type CustomDomainDto,
	createCustomDomain,
	createProtectedAccessGrant,
	createSshAccess,
	deleteCustomDomain,
	ensurePreviewExposure,
	forkSandbox,
	listCustomDomains,
	type ProtectedAccessGrantDto,
	revokeProtectedAccessGrant,
	revokeSshAccess,
	type Sandbox as SandboxDto,
	type SandboxListItem as SandboxListItemDto,
	type SshAccessDto,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import { getUserHomeDir, getWorkDir } from '@snapflow/toolbox-api-client';
import type { CodeInterpreter } from './code-interpreter.js';
import type { ComputerUse } from './computer-use.js';
import type { EdgeToolboxSession } from './edge-toolbox-session.js';
import { SnapflowNotFoundError } from './errors/snapflow-error.js';
import type { FileSystem } from './file-system.js';
import type { Git } from './git.js';
import { type LspLanguageId, LspServer } from './lsp-server.js';
import type { Ports } from './ports.js';
import type { Process } from './process.js';
import type { SandboxExposures } from './sandbox/sandbox-exposures.js';
import { SandboxLifecycle } from './sandbox/sandbox-lifecycle.js';
import type { SandboxSecretBindings } from './sandbox/sandbox-secret-bindings.js';
import { createSandboxServices } from './sandbox/sandbox-services.js';
import { CODE_TOOLBOX_LANGUAGE_LABEL } from './snapflow.types.js';
import {
	IDEMPOTENCY_KEY_HEADER,
	requestSignal,
	SSH_ACCESS_TOKEN_HEADER,
} from './utils/http.js';
import {
	type IdempotentOperationOptions,
	resolveIdempotencyKey,
} from './utils/idempotency.js';
import {
	assertNonNegativeTimeout,
	DEFAULT_SANDBOX_TIMEOUT_SECONDS,
	Deadline,
} from './utils/timeout.js';

export class Sandbox extends SandboxLifecycle {
	public readonly fs: FileSystem;
	public readonly git: Git;
	public readonly ports: Ports;
	public readonly process: Process;
	public readonly computerUse: ComputerUse;
	public readonly codeInterpreter: CodeInterpreter;
	public readonly exposures: SandboxExposures;
	public readonly secretBindings: SandboxSecretBindings;

	private readonly toolbox: EdgeToolboxSession;

	constructor(sandboxDto: SandboxDto | SandboxListItemDto, client: Client) {
		super(sandboxDto, client);
		const services = createSandboxServices({
			sandboxId: this.id,
			language: sandboxDto.labels?.[CODE_TOOLBOX_LANGUAGE_LABEL],
			client,
		});
		this.fs = services.fs;
		this.git = services.git;
		this.ports = services.ports;
		this.process = services.process;
		this.codeInterpreter = services.codeInterpreter;
		this.computerUse = services.computerUse;
		this.exposures = services.exposures;
		this.secretBindings = services.secretBindings;
		this.toolbox = services.toolbox;
	}

	protected invalidateToolboxSession(): void {
		this.toolbox.invalidate();
	}

	public async getUserHomeDir(): Promise<string | undefined> {
		const response = await getUserHomeDir({
			client: await this.toolbox.client(),
		});
		return response.data.dir;
	}

	public async getWorkDir(): Promise<string | undefined> {
		const response = await getWorkDir({ client: await this.toolbox.client() });
		return response.data.dir;
	}

	public async createLspServer(
		languageId: LspLanguageId | string,
		pathToProject: string
	): Promise<LspServer> {
		return new LspServer(
			languageId as LspLanguageId,
			pathToProject,
			this.toolbox.client
		);
	}

	public async _experimental_fork(
		params?: { name?: string } & IdempotentOperationOptions,
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS
	): Promise<Sandbox> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const response = await forkSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			headers: {
				[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(params?.idempotencyKey),
			},
			body: { name: params?.name },
			signal: requestSignal(timeout),
		});

		const forkedSandbox = new Sandbox(response.data, this.client);
		await forkedSandbox.waitUntilStarted(deadline.remainingTimeoutSeconds());

		return forkedSandbox;
	}

	public async getPreviewLink(port: number): Promise<ProtectedAccessGrantDto> {
		return this.createPreviewAccess(port);
	}

	public async getSignedPreviewUrl(
		port: number,
		expiresInSeconds?: number
	): Promise<ProtectedAccessGrantDto> {
		return this.createPreviewAccess(port, expiresInSeconds);
	}

	public async expireSignedPreviewUrl(
		port: number,
		token: string
	): Promise<void> {
		const exposureId = await this.existingPreviewExposureId(port);
		await revokeProtectedAccessGrant({
			client: this.client,
			path: {
				sandboxId: this.id,
				exposureId,
				token,
			},
		});
	}

	public async addCustomDomain(
		port: number,
		hostname: string,
		options: IdempotentOperationOptions = {}
	): Promise<CustomDomainDto> {
		const exposureId = await this.ensurePreviewExposureId(port);
		return (
			await createCustomDomain({
				client: this.client,
				path: { sandboxId: this.id, exposureId },
				headers: {
					[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(
						options.idempotencyKey
					),
				},
				body: { hostname },
			})
		).data;
	}

	public async listCustomDomains(port: number): Promise<CustomDomainDto[]> {
		const exposure = await this.exposures.findPreview(port);
		const domains: CustomDomainDto[] = [];
		if (!exposure) return domains;
		const exposureId = exposure.id;
		let cursor: string | undefined;
		do {
			const page = (
				await listCustomDomains({
					client: this.client,
					path: { sandboxId: this.id, exposureId },
					query: { cursor },
				})
			).data;
			domains.push(...page.items);
			cursor = page.nextCursor ?? undefined;
		} while (cursor);
		return domains;
	}

	public async removeCustomDomain(
		port: number,
		domainId: string
	): Promise<void> {
		const exposureId = await this.existingPreviewExposureId(port);
		await deleteCustomDomain({
			client: this.client,
			path: { sandboxId: this.id, exposureId, domainId },
		});
	}

	private async ensurePreviewExposureId(port: number): Promise<string> {
		const exposure = (
			await ensurePreviewExposure({
				client: this.client,
				path: { sandboxId: this.id, port },
			})
		).data;
		return exposure.id;
	}

	private async existingPreviewExposureId(port: number): Promise<string> {
		const exposure = await this.exposures.findPreview(port);
		if (!exposure) {
			throw new SnapflowNotFoundError(
				`Sandbox ${this.id} has no preview exposure on port ${port}`
			);
		}
		return exposure.id;
	}

	private async createPreviewAccess(
		port: number,
		sessionLifetimeSeconds?: number
	): Promise<ProtectedAccessGrantDto> {
		const exposureId = await this.ensurePreviewExposureId(port);
		return (
			await createProtectedAccessGrant({
				client: this.client,
				path: {
					sandboxId: this.id,
					exposureId,
				},
				headers: { [IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey() },
				body: { sessionLifetimeSeconds },
			})
		).data;
	}

	public async createSshAccess(
		expiresInMinutes?: number,
		options: IdempotentOperationOptions = {}
	): Promise<SshAccessDto> {
		return (
			await createSshAccess({
				client: this.client,
				path: { sandboxIdOrName: this.id },
				headers: {
					[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(
						options.idempotencyKey
					),
				},
				query: { expiresInMinutes },
			})
		).data;
	}

	public async revokeSshAccess(token: string): Promise<void> {
		await revokeSshAccess({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			headers: { [SSH_ACCESS_TOKEN_HEADER]: token },
		});
	}
}
