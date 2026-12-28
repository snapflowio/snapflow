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
import { IDEMPOTENCY_KEY_HEADER } from '@snapflow/schemas/common/constants/idempotency.constants';
import { requestSignal } from '../utils/http';
import { resolveIdempotencyKey } from '../utils/idempotency';
import { type CursorPageData, PagePromise } from './pagination';

export interface ApiContext {
	readonly client: Client;
	readonly timeout: number;
	readonly fetch: typeof fetch;
	readonly baseFetch: typeof fetch;
}

export interface RequestOptions {
	signal?: AbortSignal;
	timeout?: number;
	idempotencyKey?: string;
}

interface TransportOptions {
	client: Client;
	signal?: AbortSignal;
}

export type Operation<TArgs, TData> = (
	options: TArgs & TransportOptions
) => Promise<{ data: TData }>;

const ROLLOUT_TIMEOUT_SECONDS = 660;

export function rolloutOptions(options: RequestOptions = {}): RequestOptions {
	return { ...options, timeout: options.timeout ?? ROLLOUT_TIMEOUT_SECONDS };
}

export function idempotencyHeaders(options?: RequestOptions) {
	return {
		[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(options?.idempotencyKey),
	};
}

export async function sendRequest<TArgs, TData>(
	context: ApiContext,
	operation: Operation<TArgs, TData>,
	args: TArgs,
	options: RequestOptions = {}
): Promise<TData> {
	const { data } = await operation({
		...args,
		client: context.client,
		signal: requestSignal(options.timeout ?? context.timeout, options.signal),
	});
	return data;
}

export abstract class ApiResource {
	constructor(protected readonly context: ApiContext) {}

	protected request<TArgs, TData>(
		operation: Operation<TArgs, TData>,
		args: TArgs,
		options?: RequestOptions
	): Promise<TData> {
		return sendRequest(this.context, operation, args, options);
	}

	protected paginate<TItem>(
		fetchPage: (cursor: string | undefined) => Promise<CursorPageData<TItem>>
	): PagePromise<TItem> {
		return new PagePromise(fetchPage);
	}
}

export type QueryOf<TData extends { query?: unknown }> = NonNullable<
	TData['query']
>;

export type ListQueryOf<TData extends { query?: unknown }> = Omit<
	QueryOf<TData>,
	'cursor'
>;
