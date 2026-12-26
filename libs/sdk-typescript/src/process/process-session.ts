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
	createSession,
	deleteSession,
	getSession,
	type SessionExecuteRequest,
	sessionExecuteCommand,
} from '@snapflow/toolbox-api-client';
import type { ToolboxAccess } from '../edge/edge-toolbox-session';
import { createSnapflowError } from '../errors/snapflow-error';
import { CommandHandle } from './command-handle';

export type SessionRunSettings = Omit<
	SessionExecuteRequest,
	'command' | 'runAsync'
>;

export class ProcessSession {
	constructor(
		private readonly toolbox: ToolboxAccess,
		readonly id: string,
		private readonly ownedByCommands = false
	) {}

	async get() {
		const { data } = await getSession({
			client: await this.toolbox.client(),
			path: { sessionId: this.id },
		});
		return data;
	}

	async delete(): Promise<void> {
		await deleteSession({
			client: await this.toolbox.client(),
			path: { sessionId: this.id },
		});
	}

	async run(
		command: string,
		settings: SessionRunSettings = {},
		signal?: AbortSignal
	): Promise<CommandHandle> {
		const { data } = await sessionExecuteCommand({
			client: await this.toolbox.client(signal),
			path: { sessionId: this.id },
			body: { ...settings, command, runAsync: true },
			signal,
		});
		if (data.failure) {
			const { message, statusCode, code } = data.failure;
			throw createSnapflowError(message, {
				status: statusCode,
				code,
				cause: data.failure,
			});
		}
		return this.command(data.cmdId);
	}

	command(commandId: string): CommandHandle {
		return new CommandHandle(
			{
				toolbox: this.toolbox,
				sessionId: this.id,
				deleteSession: this.ownedByCommands ? () => this.delete() : undefined,
			},
			commandId
		);
	}
}

export async function openSession(
	toolbox: ToolboxAccess,
	sessionId: string,
	ownedByCommands: boolean
): Promise<ProcessSession> {
	await createSession({ client: await toolbox.client(), body: { sessionId } });
	return new ProcessSession(toolbox, sessionId, ownedByCommands);
}
