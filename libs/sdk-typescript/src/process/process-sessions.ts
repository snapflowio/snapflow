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
	getEntrypointLogs,
	getEntrypointSession,
	listSessions,
} from '@snapflow/toolbox-api-client';
import { Followable, type FollowOptions } from '../core/followable';
import type { ToolboxAccess } from '../edge/edge-toolbox-session';
import { type CommandOutput, followOutput } from './command-output';
import { openSession, type ProcessSession } from './process-session';

const SESSION_PREFIX = 'session-';
const ENTRYPOINT_LOGS_FOLLOW_PATH =
	'/process/session/entrypoint/logs?follow=true';

export class ProcessSessions {
	constructor(private readonly toolbox: ToolboxAccess) {}

	async create(
		sessionId = `${SESSION_PREFIX}${globalThis.crypto.randomUUID()}`
	): Promise<ProcessSession> {
		return openSession(this.toolbox, sessionId, false);
	}

	async list() {
		const { data } = await listSessions({
			client: await this.toolbox.client(),
		});
		return data;
	}

	async entrypoint() {
		const { data } = await getEntrypointSession({
			client: await this.toolbox.client(),
		});
		return data;
	}

	entrypointLogs({ signal }: FollowOptions = {}) {
		return new Followable(
			async () => {
				const { data } = await getEntrypointLogs({
					client: await this.toolbox.client(),
				});
				return data;
			},
			(): AsyncIterable<CommandOutput> =>
				followOutput(this.toolbox, ENTRYPOINT_LOGS_FOLLOW_PATH, signal)
		);
	}
}
