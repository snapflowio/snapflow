/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CreateApiKey, ProjectSummary } from '@snapflow/api-client';
import {
	type CreateQueryResult,
	createMutation,
	createQuery,
} from '@tanstack/svelte-query';
import { createApiKeyMutationOptions } from '#lib/api/organizations/api-keys.ts';
import { allProjectsQueryOptions } from '#lib/api/projects.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import CreateApiKeyModal from '#lib/features/organizations/components/create-api-key-modal.svelte';
import { API_KEY_SCOPE_OPTIONS } from '#lib/features/organizations/lib/api-key-permissions.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

const NO_CREATE_PERMISSION_REASON = "Your role can't create API keys";
const NO_SCOPES_REASON = 'Your role has no permissions a key could use';
const CREATE_OPTIONS = { size: ModalSize.Lg } as const;

export class ApiKeyCreation {
	readonly #auth = getAuth();
	readonly #permission = getOrganizationPermission();
	readonly #organizationId = $derived(this.#auth.activeOrganizationId ?? '');
	readonly #mutation = createMutation(() =>
		createApiKeyMutationOptions(this.#organizationId)
	);

	#showing = $state(false);
	created = $state(false);
	readonly canReadProjects = $derived(
		this.#permission.can({ projects: ['read'] })
	);
	readonly scopeOptions = $derived(
		API_KEY_SCOPE_OPTIONS.filter((option) =>
			this.#permission.can(option.permission)
		)
	);
	readonly disabledReason = $derived.by(() => {
		if (!this.#permission.can({ apiKey: ['create'] })) {
			return NO_CREATE_PERMISSION_REASON;
		}
		if (this.scopeOptions.length === 0) return NO_SCOPES_REASON;
		return undefined;
	});
	readonly projectsQuery: CreateQueryResult<ProjectSummary[]>;
	readonly projectOptions: readonly ChipOption[] | undefined;

	constructor(needsProjects: () => boolean = () => false) {
		this.projectsQuery = createQuery(() => ({
			...allProjectsQueryOptions(),
			enabled: this.canReadProjects && (this.#showing || needsProjects()),
		}));
		this.projectOptions = $derived(
			this.projectsQuery.data?.map((project) => ({
				label: project.name,
				value: project.id,
			}))
		);
	}

	show = async (): Promise<void> => {
		if (this.disabledReason !== undefined) return;
		this.#showing = true;
		await modals.open(CreateApiKeyModal, { creation: this }, CREATE_OPTIONS);
		this.#showing = false;
	};

	createKey = async (body: CreateApiKey): Promise<string | null> => {
		let secret: string | null = null;
		await submitMutation(async () => {
			const created = await this.#mutation.mutateAsync(body);
			secret = created.key;
			this.created = true;
		});
		return secret;
	};
}
