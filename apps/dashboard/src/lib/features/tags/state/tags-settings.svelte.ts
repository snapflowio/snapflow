/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Tag, TagListItem } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import * as z from 'zod';
import { deleteTagMutationOptions, tagsQueryOptions } from '#lib/api/tags.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import {
	type ConfirmCopy,
	ConfirmTone,
	confirm,
} from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import TagModal from '#lib/features/tags/components/tag-modal.svelte';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';

const NO_WRITE_REASON = 'You need project write access';
const tagsSearchSchema = z.object({ search: z.string().catch('') });

function deleteTagConfirmCopy(tag: Tag): ConfirmCopy {
	return {
		title: 'Delete tag',
		text: [
			'Are you sure you want to delete the tag ',
			{ text: tag.name, bold: true },
			'? This will remove the tag from all projects and services. ',
			{ text: 'This action cannot be undone.', error: true },
		],
		confirmLabel: 'Delete tag',
	};
}

export class TagsSettings {
	readonly #permission = getOrganizationPermission();
	readonly search = new SearchParams(tagsSearchSchema).text('search');
	readonly tagsQuery = createQuery(() => tagsQueryOptions());
	readonly deleteMutation = createMutation(() => deleteTagMutationOptions());

	readonly canWrite = $derived(this.#permission.can({ projects: ['write'] }));
	readonly allTags: readonly TagListItem[] = $derived(
		this.tagsQuery.data ?? []
	);
	readonly tags: readonly TagListItem[] = $derived(
		this.allTags.filter(({ name }) => matchesSearch(this.search.value, [name]))
	);
	readonly create: ResourceCreateAction = $derived({
		label: 'Create tag',
		disabled: !this.canWrite,
		disabledReason: NO_WRITE_REASON,
		onSelect: () => this.openModal(null),
	});

	openModal = (tag: Tag | null): void => {
		void modals.open(TagModal, { tag });
	};

	confirmDelete = (tag: Tag): void => {
		void confirm({
			...deleteTagConfirmCopy(tag),
			tone: ConfirmTone.Danger,
			action: () => this.deleteMutation.mutateAsync(tag),
		});
	};

	rowActions = (tag: Tag): ResourceRowAction[] => [
		{
			icon: Pen,
			label: 'Edit',
			visible: this.canWrite,
			onSelect: () => this.openModal(tag),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			visible: this.canWrite,
			onSelect: () => this.confirmDelete(tag),
		},
	];
}
