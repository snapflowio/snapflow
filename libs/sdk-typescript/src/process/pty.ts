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
	createPtySession,
	deletePtySession,
	getPtySession,
	listPtySessions,
	resizePtySession,
} from '@snapflow/toolbox-api-client';
import {
	type ToolboxAccess,
	withToolboxWebSocket,
} from '../edge/edge-toolbox-session';
import { PtyHandle } from './pty-handle';

const PTY_SESSION_PREFIX = 'pty-';

export interface PtyConnectOptions {
	onData: (data: Uint8Array) => void | Promise<void>;
	signal?: AbortSignal;
}

export interface PtyCreateOptions extends PtyConnectOptions {
	id?: string;
	cwd?: string;
	env?: Record<string, string>;
	cols?: number;
	rows?: number;
}

export class PtySession {
	constructor(
		private readonly toolbox: ToolboxAccess,
		readonly id: string
	) {}

	connect({ onData, signal }: PtyConnectOptions): Promise<PtyHandle> {
		return withToolboxWebSocket(
			this.toolbox,
			`/process/pty/${encodeURIComponent(this.id)}/connect`,
			async (ws) => {
				const handle = new PtyHandle(
					ws,
					(cols, rows) => this.resize(cols, rows),
					() => this.kill(),
					onData,
					this.id
				);
				try {
					await handle.waitForConnection();
				} catch (error) {
					await handle.disconnect();
					throw error;
				}
				return handle;
			},
			signal
		);
	}

	async get() {
		const { data } = await getPtySession({
			client: await this.toolbox.client(),
			path: { sessionId: this.id },
		});
		return data;
	}

	async resize(cols: number, rows: number) {
		const { data } = await resizePtySession({
			client: await this.toolbox.client(),
			path: { sessionId: this.id },
			body: { cols, rows },
		});
		return data;
	}

	async kill(): Promise<void> {
		await deletePtySession({
			client: await this.toolbox.client(),
			path: { sessionId: this.id },
		});
	}
}

export class PtySessions {
	constructor(private readonly toolbox: ToolboxAccess) {}

	async create({
		id = `${PTY_SESSION_PREFIX}${globalThis.crypto.randomUUID()}`,
		cwd,
		env,
		cols,
		rows,
		...connect
	}: PtyCreateOptions): Promise<PtyHandle> {
		const { data } = await createPtySession({
			client: await this.toolbox.client(connect.signal),
			body: { id, cwd, envs: env, cols, rows, lazyStart: true },
			signal: connect.signal,
		});
		const session = new PtySession(this.toolbox, data.sessionId);
		try {
			return await session.connect(connect);
		} catch (connectError) {
			try {
				await session.kill();
			} catch (killError) {
				throw new AggregateError(
					[connectError, killError],
					`PTY session ${data.sessionId} failed to connect and could not be removed`
				);
			}
			throw connectError;
		}
	}

	async list() {
		const { data } = await listPtySessions({
			client: await this.toolbox.client(),
		});
		return data.sessions;
	}
}
