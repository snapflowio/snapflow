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
	createProtectedAccessGrant,
	type ProtectedAccessGrant,
	requestSystemExposure,
	SystemExposureService,
} from '@snapflow/api-client';
import {
	type ApiContext,
	idempotencyHeaders,
	type RequestOptions,
	sendRequest,
} from '../core/api-resource';

const DESKTOP_EXPOSURE_LEASE_SECONDS = 300;

export interface DesktopLinkOptions extends RequestOptions {
	sessionLifetimeSeconds?: number;
}

export type DesktopLink = ProtectedAccessGrant;

export type DesktopLinkProvider = (
	options?: DesktopLinkOptions
) => Promise<DesktopLink>;

export async function createDesktopLink(
	context: ApiContext,
	sandboxId: string,
	options: DesktopLinkOptions = {}
): Promise<DesktopLink> {
	const headers = idempotencyHeaders(options);
	const exposure = await sendRequest(
		context,
		requestSystemExposure,
		{
			path: { sandboxId, service: SystemExposureService.Desktop },
			headers,
			body: { durationSeconds: DESKTOP_EXPOSURE_LEASE_SECONDS },
		},
		options
	);
	return sendRequest(
		context,
		createProtectedAccessGrant,
		{
			path: { sandboxId, exposureId: exposure.id },
			headers,
			body: { sessionLifetimeSeconds: options.sessionLifetimeSeconds },
		},
		options
	);
}
