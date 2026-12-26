/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	Project,
	ProjectPlacementPolicyInput,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	projectQueryOptions,
	updateProjectMutationOptions,
} from '#lib/api/projects.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import {
	type HeaderAction,
	saveDiscardActions,
} from '#lib/components/page/header-actions.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

type PlacementValues = Required<ProjectPlacementPolicyInput>;

const NO_POLICY: PlacementValues = {
	allowedCountries: [],
	verifiedOnly: false,
};

function savedPolicy(project: Project | undefined): PlacementValues {
	return project
		? {
				allowedCountries: [...project.placementPolicy.allowedCountries],
				verifiedOnly: project.placementPolicy.verifiedOnly,
			}
		: NO_POLICY;
}

function sameCountries(
	left: readonly string[],
	right: readonly string[]
): boolean {
	const sorted = [...right].sort();
	return (
		left.length === right.length &&
		[...left].sort().every((code, index) => code === sorted[index])
	);
}

export class ProjectPlacementEditor {
	readonly #permission = getOrganizationPermission();
	readonly #projectId: () => string;
	readonly query;
	readonly #update = createMutation(() => updateProjectMutationOptions());

	edits = $state<Partial<PlacementValues>>({});

	readonly canWrite = $derived(this.#permission.can({ projects: ['write'] }));
	readonly saving = $derived(this.#update.isPending);
	readonly #saved = $derived.by(() => savedPolicy(this.query.data));
	readonly values: PlacementValues = $derived({
		...this.#saved,
		...this.edits,
	});
	readonly dirty = $derived(
		this.values.verifiedOnly !== this.#saved.verifiedOnly ||
			!sameCountries(this.values.allowedCountries, this.#saved.allowedCountries)
	);
	readonly violations = $derived.by(
		() => this.query.data?.placementViolations ?? []
	);
	readonly actions: HeaderAction[] = $derived(
		this.canWrite
			? saveDiscardActions({
					dirty: this.dirty,
					saving: this.saving,
					onSave: () => void this.save(),
					onDiscard: () => this.discard(),
				})
			: []
	);

	constructor(projectId: () => string) {
		this.#projectId = projectId;
		this.query = createQuery(() => projectQueryOptions(this.#projectId()));
	}

	edit = <K extends keyof PlacementValues>(
		key: K,
		value: PlacementValues[K]
	): void => {
		this.edits = { ...this.edits, [key]: value };
	};

	discard = (): void => {
		this.edits = {};
	};

	save = async (): Promise<void> => {
		const saved = await submitMutation(() =>
			this.#update.mutateAsync({
				project: { id: this.#projectId() },
				body: { placementPolicy: this.values },
			})
		);
		if (saved) this.edits = {};
	};
}
