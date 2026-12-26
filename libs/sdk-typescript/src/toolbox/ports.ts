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
	getPorts,
	isPortInUse,
	type PortList,
} from '@snapflow/toolbox-api-client';
import type { ToolboxClientProvider } from '../edge/edge-toolbox-session';

export class Ports {
	constructor(private readonly toolbox: ToolboxClientProvider) {}

	public async list(): Promise<PortList['ports']> {
		const response = await getPorts({ client: await this.toolbox() });
		return response.data.ports;
	}

	public async isInUse(port: number): Promise<boolean> {
		const response = await isPortInUse({
			client: await this.toolbox(),
			path: { port },
		});
		return response.data.isInUse;
	}
}
