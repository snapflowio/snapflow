/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DatabaseCredentials } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { revealDatabaseCredentialsMutationOptions } from '#lib/api/databases.ts';

export type CredentialSelector = (
	credentials: DatabaseCredentials
) => string | null;

export class CredentialsSource {
	readonly #reveal;
	current = $state.raw<DatabaseCredentials | null>(null);

	constructor(databaseId: () => string) {
		this.#reveal = createMutation(() =>
			revealDatabaseCredentialsMutationOptions(databaseId())
		);
	}

	get pending(): boolean {
		return this.#reveal.isPending;
	}

	read = async (select: CredentialSelector): Promise<string | null> => {
		const known = this.current && select(this.current);
		if (known) return known;
		const credentials = await this.#reveal.mutateAsync();
		this.current = credentials;
		return select(credentials);
	};

	reset = (): void => {
		this.current = null;
	};
}
