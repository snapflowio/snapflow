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
	type KeyboardTypeRequest,
	pressHotkey,
	pressKey,
	typeText,
} from '@snapflow/toolbox-api-client';
import type { ToolboxClientProvider } from '../edge/edge-toolbox-session';

export class Keyboard {
	constructor(private readonly toolbox: ToolboxClientProvider) {}

	public async type(
		text: string,
		options: Pick<KeyboardTypeRequest, 'delay'> = {}
	): Promise<void> {
		await typeText({
			client: await this.toolbox(),
			body: { ...options, text },
		});
	}

	public async press(key: string, modifiers: string[] = []): Promise<void> {
		await pressKey({ client: await this.toolbox(), body: { key, modifiers } });
	}

	public async hotkey(keys: string): Promise<void> {
		await pressHotkey({ client: await this.toolbox(), body: { keys } });
	}
}
