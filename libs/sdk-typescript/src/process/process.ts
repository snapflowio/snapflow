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
	codeRun,
	type ExecuteRequest,
	executeCommand,
} from '@snapflow/toolbox-api-client';
import { quote } from 'shell-quote';
import type { ToolboxAccess } from '../edge/edge-toolbox-session';
import { HttpStatus, SdkErrorCode } from '../errors/error-catalog';
import {
	SnapflowTimeoutError,
	SnapflowValidationError,
} from '../errors/snapflow-error';
import { parseChart } from '../types/charts';
import type { CommandHandle, CommandResult } from './command-handle';
import { openSession, ProcessSession } from './process-session';
import { ProcessSessions } from './process-sessions';

const EXEC_SESSION_PREFIX = 'exec-';
const COMMAND_SEPARATOR = ' && ';
const TIMED_OUT_MESSAGE =
	'The command was stopped because it reached its timeout';

export interface SpawnOptions {
	cwd?: string;
	env?: Record<string, string>;
}

export interface ExecOptions
	extends SpawnOptions,
		Pick<ExecuteRequest, 'user'> {
	timeout?: number;
	signal?: AbortSignal;
}

export interface CodeRunOptions {
	argv?: string[];
	env?: Record<string, string>;
	timeout?: number;
	signal?: AbortSignal;
}

function commandTimeout(cause: unknown): SnapflowTimeoutError {
	return new SnapflowTimeoutError(TIMED_OUT_MESSAGE, {
		status: HttpStatus.REQUEST_TIMEOUT,
		code: SdkErrorCode.COMMAND_TIMEOUT,
		cause,
	});
}

function sessionCommand(command: string, { cwd, env }: SpawnOptions): string {
	const steps = [
		...(cwd ? [`cd ${quote([cwd])}`] : []),
		...Object.entries(env ?? {}).map(
			([name, value]) => `export ${quote([`${name}=${value}`])}`
		),
		command,
	];
	return steps.join(COMMAND_SEPARATOR);
}

export class Process {
	public readonly sessions: ProcessSessions;

	constructor(
		private readonly toolbox: ToolboxAccess,
		private readonly language: () => Promise<string | undefined>
	) {
		this.sessions = new ProcessSessions(toolbox);
	}

	session(sessionId: string): ProcessSession {
		return new ProcessSession(this.toolbox, sessionId);
	}

	async exec(
		command: string,
		options: ExecOptions = {}
	): Promise<CommandResult> {
		const { cwd, env, user, timeout, signal } = options;
		const { data } = await executeCommand({
			client: await this.toolbox.client(signal),
			body: { command, cwd, envs: env, timeout, user },
			signal,
		});
		if (data.timedOut) throw commandTimeout(data);
		return {
			exitCode: data.exitCode,
			stdout: data.stdout,
			stderr: data.stderr,
		};
	}

	async spawn(
		command: string,
		options: SpawnOptions = {}
	): Promise<CommandHandle> {
		const session = await openSession(
			this.toolbox,
			`${EXEC_SESSION_PREFIX}${globalThis.crypto.randomUUID()}`,
			true
		);
		try {
			return await session.run(sessionCommand(command, options));
		} catch (error) {
			await session.delete();
			throw error;
		}
	}

	async runCode(code: string, options: CodeRunOptions = {}) {
		const language = await this.language();
		if (!language) {
			throw new SnapflowValidationError(
				'This sandbox has no code language; create it with { language }'
			);
		}
		const { data } = await codeRun({
			client: await this.toolbox.client(options.signal),
			body: {
				code,
				language,
				argv: options.argv,
				envs: options.env,
				timeout: options.timeout,
			},
			signal: options.signal,
		});
		if (data.timedOut) throw commandTimeout(data);
		return {
			exitCode: data.exitCode,
			stdout: data.stdout,
			stderr: data.stderr,
			charts: data.artifacts?.charts?.map(parseChart) ?? [],
		};
	}
}
