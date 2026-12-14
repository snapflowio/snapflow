/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_AVAILABILITY } from '@snapflow/schemas/template/enums/template-availability.enum';
import {
	TEMPLATE_CATEGORY,
	type TemplateCategory,
} from '@snapflow/schemas/template/enums/template-category.enum';
import { templateManifestSchema } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import catalog from '@snapflow/templates/generated/template-catalog.json';

const NAME_COLLATOR = new Intl.Collator('en');

export const TEMPLATES = catalog
	.map((entry) => ({
		id: entry.id,
		iconSvg: entry.iconSvg,
		manifest: templateManifestSchema.parse(entry.manifest),
	}))
	.filter(
		({ manifest }) =>
			manifest.presentation.availability === TEMPLATE_AVAILABILITY.PUBLISHED
	)
	.toSorted((left, right) =>
		NAME_COLLATOR.compare(
			left.manifest.presentation.name,
			right.manifest.presentation.name
		)
	);

export type TemplateEntry = (typeof TEMPLATES)[number];

export interface TemplateCategoryGroup {
	readonly category: TemplateCategory;
	readonly templates: readonly TemplateEntry[];
}

export const TEMPLATE_CATEGORY_GROUPS: readonly TemplateCategoryGroup[] =
	Object.values(TEMPLATE_CATEGORY)
		.map((category) => ({
			category,
			templates: TEMPLATES.filter(
				({ manifest }) => manifest.presentation.category === category
			),
		}))
		.filter(({ templates }) => templates.length > 0);
