/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Application, UpdateApplication } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import {
	applicationQueryOptions,
	updateApplicationMutationOptions,
} from '#lib/api/applications.ts';

export class ApplicationDetail {
	readonly noun = 'application';
	readonly #applicationId: () => string;
	readonly query;
	readonly update = createMutation(() => updateApplicationMutationOptions());

	constructor(applicationId: () => string) {
		this.#applicationId = applicationId;
		this.query = createQuery(() =>
			applicationQueryOptions(this.#applicationId())
		);
	}

	save = (body: UpdateApplication): Promise<Application> =>
		this.update.mutateAsync({ applicationId: this.#applicationId(), body });
}

export const [getApplicationDetail, setApplicationDetail] =
	createContext<ApplicationDetail>();
