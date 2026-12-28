/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createMutation, createQuery } from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import {
	databaseQueryOptions,
	updateDatabaseMutationOptions,
} from '#lib/api/databases.ts';

export class DatabaseDetail {
	readonly noun = 'database';
	readonly query;
	readonly #update;

	constructor(databaseId: () => string) {
		this.query = createQuery(() => databaseQueryOptions(databaseId()));
		this.#update = createMutation(() =>
			updateDatabaseMutationOptions(databaseId())
		);
	}

	get save() {
		return this.#update.mutateAsync;
	}
}

export const [getDatabaseDetail, setDatabaseDetail] =
	createContext<DatabaseDetail>();
