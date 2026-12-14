/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import { templatesQueryOptions } from '#lib/api/templates.ts';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import {
	ALL_CATEGORIES,
	groupTemplates,
	matchesTemplate,
	TEMPLATE_CATEGORY_LABEL,
	type TemplateCategoryView,
	templateCategoryOptions,
	templatesSearchSchema,
} from '#lib/features/templates/lib/template-catalog.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';

export class TemplateGallery {
	readonly #params = new SearchParams(templatesSearchSchema);
	readonly search = this.#params.text('search');
	readonly query = createQuery(() => templatesQueryOptions());

	readonly category = $derived(this.#params.current.category);
	readonly #templates = $derived(this.query.data ?? []);
	readonly categoryOptions = $derived(templateCategoryOptions(this.#templates));
	readonly groups = $derived(
		groupTemplates(
			this.#templates.filter((template) =>
				matchesTemplate(template, this.search.value)
			),
			this.category
		)
	);
	readonly narrowingTags: ResourceFilterTag[] = $derived(
		this.category === ALL_CATEGORIES
			? []
			: [
					{
						field: 'Category',
						value: TEMPLATE_CATEGORY_LABEL[this.category],
						onRemove: () => this.changeCategory(ALL_CATEGORIES),
					},
				]
	);
	readonly narrowed = $derived(
		this.search.value.trim() !== '' || this.narrowingTags.length > 0
	);

	changeCategory = (category: TemplateCategoryView): void => {
		void this.#params.update({
			category: category === ALL_CATEGORIES ? undefined : category,
		});
	};

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '', category: undefined });
	};
}
