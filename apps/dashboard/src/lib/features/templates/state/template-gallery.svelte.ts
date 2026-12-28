/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import {
	type TemplateListQuery,
	templatesQueryOptions,
	templateTagsQueryOptions,
} from '#lib/api/templates.ts';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import {
	TEMPLATE_PARAM,
	TemplateScope,
	templateGallerySearchSchema,
	templateTagOptions,
} from '#lib/features/templates/lib/template-gallery.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { withSearchParams } from '#lib/routing/search-params.ts';
import { page } from '$app/state';

const TAG_FILTER_FIELD = 'Tag';

export class TemplateGallery {
	readonly #params = new SearchParams(templateGallerySearchSchema);

	readonly search = this.#params.text('search');
	readonly tags = $derived(this.#params.current.tag);
	readonly scope = $derived(this.#params.current.scope);
	readonly openTemplateId = $derived(
		this.#params.current[TEMPLATE_PARAM] ?? null
	);
	readonly #query: TemplateListQuery = $derived({
		search: this.#params.current.search.trim() || undefined,
		tags: this.tags.length > 0 ? [...this.tags] : undefined,
		bookmarked:
			this.scope === TemplateScope.Bookmarked ? String(true) : undefined,
	});
	readonly templatesQuery = createQuery(() =>
		templatesQueryOptions(this.#query)
	);
	readonly tagsQuery = createQuery(() => templateTagsQueryOptions());
	readonly tagOptions: readonly ChipOption[] = $derived(
		templateTagOptions(this.tagsQuery.data ?? [])
	);
	readonly filterTags: readonly ResourceFilterTag[] = $derived(
		this.tags.map((tag) => ({
			field: TAG_FILTER_FIELD,
			value: tag,
			onRemove: () => this.setTags(this.tags.filter((name) => name !== tag)),
		}))
	);
	readonly narrowed = $derived(
		this.search.value.trim().length > 0 ||
			this.tags.length > 0 ||
			this.scope === TemplateScope.Bookmarked
	);

	setTags = (tags: readonly string[]): void => {
		void this.#params.update({ tag: [...tags] });
	};

	setScope = (scope: TemplateScope): void => {
		void this.#params.update({ scope });
	};

	templateHref = (templateId: string): string => {
		const url = withSearchParams(templateGallerySearchSchema, page.url, {
			[TEMPLATE_PARAM]: templateId,
		});
		return `${url.pathname}${url.search}`;
	};

	close = (): void => {
		void this.#params.update({ [TEMPLATE_PARAM]: undefined });
	};

	clear = (): void => {
		this.search.value = '';
		void this.#params.update({
			search: '',
			tag: [],
			scope: TemplateScope.All,
		});
	};
}
