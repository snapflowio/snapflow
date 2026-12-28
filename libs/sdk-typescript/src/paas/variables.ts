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
	appendEnvEntry,
	removeEnvEntry,
	setEnvValue,
} from '@snapflow/schemas/service/utils/env-document.util';
import {
	parseEnvFile,
	parseEnvFileEntries,
} from '@snapflow/schemas/service/utils/env-file.util';
import type { RequestOptions } from '../core/api-resource';
import { SnapflowValidationError } from '../errors/snapflow-error';

export interface VariableStore {
	read(options?: RequestOptions): Promise<string | null>;
	write(
		env: string,
		expectedEnv: string,
		options?: RequestOptions
	): Promise<unknown>;
}

function entriesOf(env: string, key: string) {
	return parseEnvFileEntries(env).filter((entry) => entry.key === key);
}

export class Variables {
	private lastChange: Promise<void> = Promise.resolve();

	constructor(private readonly store: VariableStore) {}

	private inOrder(change: () => Promise<void>): Promise<void> {
		const result = this.lastChange.then(change);
		this.lastChange = result.catch(() => undefined);
		return result;
	}

	async list(options?: RequestOptions): Promise<Record<string, string>> {
		return Object.fromEntries(
			parseEnvFile((await this.store.read(options)) ?? '')
		);
	}

	async get(key: string, options?: RequestOptions) {
		return parseEnvFile((await this.store.read(options)) ?? '').get(key);
	}

	set(key: string, value: string, options?: RequestOptions): Promise<void> {
		return this.inOrder(() => this.write(key, value, options));
	}

	delete(key: string, options?: RequestOptions): Promise<void> {
		return this.inOrder(() => this.remove(key, options));
	}

	private async write(key: string, value: string, options?: RequestOptions) {
		const current = (await this.store.read(options)) ?? '';
		const existing = entriesOf(current, key).at(-1);
		const next = existing
			? setEnvValue(current, existing, value)
			: appendEnvEntry(current, key, value);
		if (next === null) {
			throw new SnapflowValidationError(
				`The value of ${key} cannot be written to a dotenv file: it mixes every kind of quote with line breaks`
			);
		}
		await this.store.write(next, current, options);
	}

	private async remove(key: string, options?: RequestOptions) {
		const current = (await this.store.read(options)) ?? '';
		const entries = entriesOf(current, key);
		if (entries.length === 0) return;
		const next = entries.reduceRight(
			(env, entry) => removeEnvEntry(env, entry),
			current
		);
		await this.store.write(next, current, options);
	}
}
