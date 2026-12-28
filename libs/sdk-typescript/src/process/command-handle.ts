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
	getSessionCommand,
	getSessionCommandLogs,
	sendInput,
} from '@snapflow/toolbox-api-client';
import { Followable, type FollowOptions } from '../core/followable';
import type { ToolboxAccess } from '../edge/edge-toolbox-session';
import { SdkErrorCode } from '../errors/error-catalog';
import { SnapflowError, SnapflowNotFoundError } from '../errors/snapflow-error';
import { abortableDelay } from '../utils/async';
import { type CommandOutput, followOutput } from './command-output';

const EXIT_CODE_POLL_MILLISECONDS = 100;
const EXIT_CODE_POLL_ATTEMPTS = 50;

export interface CommandResult {
	exitCode: number;
	stdout: string;
	stderr: string;
}

export interface CommandScope {
	toolbox: ToolboxAccess;
	sessionId: string;
	deleteSession?: () => Promise<void>;
}

export class CommandHandle implements AsyncDisposable {
	constructor(
		private readonly scope: CommandScope,
		readonly id: string
	) {}

	async get() {
		const { data } = await getSessionCommand({
			client: await this.scope.toolbox.client(),
			path: this.path(),
		});
		return data;
	}

	logs({ signal }: FollowOptions = {}) {
		return new Followable(
			async () => {
				const { data } = await getSessionCommandLogs({
					client: await this.scope.toolbox.client(),
					path: this.path(),
				});
				return data;
			},
			(): AsyncIterable<CommandOutput> =>
				followOutput(
					this.scope.toolbox,
					`/process/session/${encodeURIComponent(this.scope.sessionId)}/command/${encodeURIComponent(this.id)}/logs?follow=true`,
					signal
				)
		);
	}

	async wait({ signal }: FollowOptions = {}): Promise<CommandResult> {
		let stdout = '';
		let stderr = '';
		for await (const { stream, data } of this.logs({ signal })) {
			if (stream === 'stdout') stdout += data;
			else stderr += data;
		}
		return { exitCode: await this.exitCode(signal), stdout, stderr };
	}

	async sendInput(data: string): Promise<void> {
		await sendInput({
			client: await this.scope.toolbox.client(),
			path: this.path(),
			body: { data },
		});
	}

	async [Symbol.asyncDispose](): Promise<void> {
		if (!this.scope.deleteSession) return;
		try {
			await this.scope.deleteSession();
		} catch (error) {
			if (!(error instanceof SnapflowNotFoundError)) throw error;
		}
	}

	private path() {
		return { sessionId: this.scope.sessionId, commandId: this.id };
	}

	private async exitCode(signal?: AbortSignal): Promise<number> {
		for (let attempt = 0; attempt < EXIT_CODE_POLL_ATTEMPTS; attempt++) {
			const { exitCode } = await this.get();
			if (exitCode !== undefined) return exitCode;
			await abortableDelay(EXIT_CODE_POLL_MILLISECONDS, signal);
		}
		throw new SnapflowError(
			`Command ${this.id} closed its output but reported no exit code`,
			{ code: SdkErrorCode.COMMAND_EXIT_UNKNOWN }
		);
	}
}
