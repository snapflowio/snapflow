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

import { SystemExposureService } from '@snapflow/api-client';
import {
	createClient,
	type Client as ToolboxClient,
} from '@snapflow/toolbox-api-client/client';
import type WebSocket from 'isomorphic-ws';
import type { ApiContext } from '../core/api-resource';
import type { IdResolver } from '../core/scope';
import {
	SANDBOX_UNREACHABLE_MESSAGE,
	toToolboxSnapflowError,
} from '../errors/error-mapping';
import {
	SnapflowConnectionError,
	SnapflowError,
} from '../errors/snapflow-error';
import { raceAbort } from '../utils/async';
import { CONTENT_TYPE_HEADER } from '../utils/download-response';
import {
	closeWebSocket,
	createSandboxWebSocket,
	createSandboxWebSocketUrl,
} from '../utils/websocket';
import {
	EDGE_BACKEND_ACTIVATION_TIMEOUT_MILLISECONDS,
	EdgeAccessSession,
	type EdgeConnection,
	edgeDeadline,
	edgeFetch,
	isProtectedAccessRequired,
	retryEdgeRequest,
} from './edge-access-session';

const TOOLBOX_READINESS_PATH = '/version';
const TOOLBOX_WEB_SOCKET_OPEN_ATTEMPTS = 2;
const BUFFERED_BODY_CONTENT_TYPE = 'application/json';

export type ToolboxConnectionProvider = (
	signal?: AbortSignal
) => Promise<EdgeConnection>;

export type ToolboxClientProvider = (
	signal?: AbortSignal
) => Promise<ToolboxClient>;

export interface ToolboxAccess {
	connect: ToolboxConnectionProvider;
	client: ToolboxClientProvider;
	invalidate(): void;
}

export async function withToolboxWebSocket<T>(
	toolbox: ToolboxAccess,
	path: string,
	run: (ws: WebSocket) => Promise<T>,
	signal?: AbortSignal
): Promise<T> {
	for (let attempt = 1; ; attempt++) {
		signal?.throwIfAborted();
		const connection = await toolbox.connect(signal);
		const ws = createSandboxWebSocket(
			createSandboxWebSocketUrl(connection.baseUrl, path),
			connection.headers
		);
		let opened = false;
		ws.addEventListener('open', () => {
			opened = true;
		});
		try {
			return await raceAbort(run(ws), signal, () => closeWebSocket(ws));
		} catch (error) {
			signal?.throwIfAborted();
			if (
				opened ||
				!(error instanceof SnapflowConnectionError) ||
				attempt >= TOOLBOX_WEB_SOCKET_OPEN_ATTEMPTS
			) {
				throw error;
			}
			toolbox.invalidate();
		}
	}
}

export class EdgeToolboxSession implements ToolboxAccess {
	private readonly session: EdgeAccessSession;
	private readonly toolboxClient: ToolboxClient;

	constructor(sandboxId: IdResolver, context: ApiContext) {
		this.session = new EdgeAccessSession({
			sandboxId,
			service: SystemExposureService.Toolbox,
			context,
			waitUntilReady: (connection, sessionExpiresAt) =>
				waitForToolboxBackend(context.baseFetch, connection, sessionExpiresAt),
		});
		this.toolboxClient = createToolboxClient(this.session, context.baseFetch);
	}

	public connect: ToolboxConnectionProvider = (signal) =>
		this.session.connect(signal);

	public invalidate(): void {
		this.session.invalidate();
	}

	public client: ToolboxClientProvider = async (signal) => {
		const connection = await this.connect(signal);
		this.toolboxClient.setConfig({
			baseUrl: connection.baseUrl,
			headers: connection.headers,
		});
		return this.toolboxClient;
	};
}

function createToolboxClient(
	session: EdgeAccessSession,
	baseFetch: typeof fetch
): ToolboxClient {
	const client = createClient({
		fetch: fetchRenewingAccess(session, baseFetch),
		throwOnError: true,
	});
	client.interceptors.error.use(toToolboxSnapflowError);
	return client;
}

function fetchRenewingAccess(
	session: EdgeAccessSession,
	baseFetch: typeof fetch
): typeof fetch {
	return async (input, init) => {
		const request = new Request(input, init);
		const replay = hasBufferedBody(request) ? request.clone() : undefined;
		const response = await baseFetch(request);
		if (!isProtectedAccessRequired(response)) return response;
		session.invalidate();
		if (!replay) return response;
		await response.body?.cancel();
		const { headers } = await session.connect(replay.signal);
		for (const [name, value] of Object.entries(headers)) {
			replay.headers.set(name, value);
		}
		const renewed = await baseFetch(replay);
		if (isProtectedAccessRequired(renewed)) session.invalidate();
		return renewed;
	};
}

function hasBufferedBody(request: Request): boolean {
	return (
		request.body === null ||
		(request.headers
			.get(CONTENT_TYPE_HEADER)
			?.startsWith(BUFFERED_BODY_CONTENT_TYPE) ??
			false)
	);
}

async function waitForToolboxBackend(
	baseFetch: typeof fetch,
	connection: EdgeConnection,
	sessionExpiresAt: number
): Promise<void> {
	const readinessUrl = new URL(
		TOOLBOX_READINESS_PATH,
		connection.baseUrl
	).toString();
	const response = await retryEdgeRequest({
		deadline: edgeDeadline(
			EDGE_BACKEND_ACTIVATION_TIMEOUT_MILLISECONDS,
			sessionExpiresAt
		),
		timeoutMessage: SANDBOX_UNREACHABLE_MESSAGE,
		send: (timeout) =>
			edgeFetch(
				baseFetch,
				readinessUrl,
				{ headers: connection.headers },
				timeout
			),
	});
	await response.body?.cancel();
	if (!response.ok) {
		throw new SnapflowError(
			`The sandbox did not answer (HTTP ${response.status}). Call sandbox.get() and check its state and termination, because a sandbox stops when its main command ends.`,
			{ status: response.status }
		);
	}
}
