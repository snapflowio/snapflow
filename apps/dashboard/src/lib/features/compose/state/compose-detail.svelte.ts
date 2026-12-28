/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Compose, UpdateCompose } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import {
	composeQueryOptions,
	updateComposeMutationOptions,
} from '#lib/api/compose.ts';

export class ComposeDetail {
	readonly noun = 'project';
	readonly #composeId: () => string;
	readonly query;
	readonly update = createMutation(() => updateComposeMutationOptions());

	constructor(composeId: () => string) {
		this.#composeId = composeId;
		this.query = createQuery(() => composeQueryOptions(this.#composeId()));
	}

	save = (body: UpdateCompose): Promise<Compose> =>
		this.update.mutateAsync({ composeId: this.#composeId(), body });
}

export const [getComposeDetail, setComposeDetail] =
	createContext<ComposeDetail>();
