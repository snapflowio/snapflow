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

import type { Client } from '@snapflow/api-client/client';
import { createRequestSnapflowError } from '../errors/snapflow-error';
import type { Image } from '../image/image';
import type { Deadline } from '../utils/timeout';

export async function uploadImageContext(
	client: Client,
	image: Image,
	deadline: Deadline,
	callerSignal?: AbortSignal
): Promise<string[]> {
	if (!image.contextList.length) {
		return [];
	}
	const { uploadBuildContexts } = await import('./object-storage');
	const signal = deadline.signal(callerSignal);
	try {
		return await uploadBuildContexts(client, image.contextList, signal);
	} catch (error) {
		throw signal?.aborted && !callerSignal?.aborted
			? createRequestSnapflowError(signal.reason)
			: error;
	}
}
