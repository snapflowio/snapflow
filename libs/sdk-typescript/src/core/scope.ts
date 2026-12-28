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
	createRequestSnapflowError,
	SnapflowNotFoundError,
	SnapflowValidationError,
} from '../errors/snapflow-error';
import { raceAbort } from '../utils/async';
import { requestSignal } from '../utils/http';
import {
	type ApiContext,
	ApiResource,
	type RequestOptions,
} from './api-resource';

export type IdResolver = (options?: RequestOptions) => Promise<string>;

const UUID_PATTERN =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
	return UUID_PATTERN.test(value);
}

export function knownId(id: string): IdResolver {
	return () => Promise.resolve(id);
}

export function memoized<T>(load: () => Promise<T>): () => Promise<T> {
	let loaded: Promise<T> | undefined;
	return () => {
		loaded ??= load().catch((error: unknown) => {
			loaded = undefined;
			throw error;
		});
		return loaded;
	};
}

export function idOrName(
	nameOrId: string,
	lookup: (name: string) => Promise<string>
): IdResolver {
	if (isUuid(nameOrId)) return knownId(nameOrId);
	const lookedUp = memoized(() => lookup(nameOrId));
	return (options = {}) =>
		raceAbort(lookedUp(), requestSignal(options.timeout, options.signal)).catch(
			(error: unknown) => {
				throw createRequestSnapflowError(error);
			}
		);
}

export async function onlyMatch<TItem extends { id: string }>(
	items: AsyncIterable<TItem>,
	matches: (item: TItem) => boolean,
	missing: string,
	ambiguous: string
): Promise<string> {
	let found: string | undefined;
	for await (const item of items) {
		if (!matches(item)) continue;
		if (found) throw new SnapflowValidationError(ambiguous);
		found = item.id;
	}
	if (!found) throw new SnapflowNotFoundError(missing);
	return found;
}

export abstract class ScopedResource extends ApiResource {
	constructor(
		context: ApiContext,
		protected readonly scopeId: IdResolver
	) {
		super(context);
	}
}

export abstract class NamedHandle extends ScopedResource {
	id(options?: RequestOptions): Promise<string> {
		return this.scopeId(options);
	}
}

export abstract class ResourceHandle extends ApiResource {
	constructor(
		context: ApiContext,
		readonly id: string
	) {
		super(context);
	}
}
