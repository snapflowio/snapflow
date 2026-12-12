/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Template,
	TemplateCategory,
	TemplateUnavailableReason,
} from '@snapflow/api-client';
import * as z from 'zod';
import type { ChipSwitchOption } from '#lib/components/ui/chip/chip-switch.svelte';
import { matchesSearch } from '#lib/utils/text.ts';

export const ALL_CATEGORIES = 'all';

export const TEMPLATE_OWNERS_NOTICE =
	'All product names, logos and brands are property of their respective owners.';

export type TemplateCategoryView = TemplateCategory | typeof ALL_CATEGORIES;

export const TEMPLATE_CATEGORY_LABEL = {
	[TemplateCategory.GameServer]: 'Game servers',
	[TemplateCategory.Ai]: 'AI',
	[TemplateCategory.Developer]: 'Developer tools',
	[TemplateCategory.Automation]: 'Automation',
	[TemplateCategory.Monitoring]: 'Monitoring',
	[TemplateCategory.Database]: 'Databases',
	[TemplateCategory.Storage]: 'Storage',
	[TemplateCategory.Productivity]: 'Productivity',
	[TemplateCategory.Media]: 'Media',
	[TemplateCategory.Security]: 'Security',
} as const satisfies Record<TemplateCategory, string>;

const CATEGORY_ORDER = Object.values(TemplateCategory);

const UNAVAILABLE_REASON_LABEL = {
	[TemplateUnavailableReason.ImagePreparing]: 'Preparing',
	[TemplateUnavailableReason.PublicIngressDisabled]:
		'Public ports are turned off',
	[TemplateUnavailableReason.Hidden]: 'Not offered right now',
	[TemplateUnavailableReason.EdgeEgressRequired]: 'Needs public edge addresses',
} as const satisfies Record<TemplateUnavailableReason, string>;

const UNAVAILABLE_REASON_DETAIL = {
	[TemplateUnavailableReason.ImagePreparing]:
		'Its image is still being prepared. Try again in a few minutes.',
	[TemplateUnavailableReason.PublicIngressDisabled]:
		'It needs public TCP or UDP ports, which are turned off on this platform right now.',
	[TemplateUnavailableReason.Hidden]:
		'It was withdrawn. Deployments you already have keep running.',
	[TemplateUnavailableReason.EdgeEgressRequired]:
		'The app announces its own public address, which Snapflow cannot provide yet.',
} as const satisfies Record<TemplateUnavailableReason, string>;

export interface TemplateCategoryGroup {
	category: TemplateCategory;
	label: string;
	templates: readonly Template[];
}

export const templatesSearchSchema = z.object({
	search: z.string().catch(''),
	category: z
		.union([z.literal(ALL_CATEGORIES), z.enum(TemplateCategory)])
		.catch(ALL_CATEGORIES),
});

export function templateUnavailableLabel(template: Template): string | null {
	const [reason] = template.availability.reasons;
	return reason ? UNAVAILABLE_REASON_LABEL[reason] : null;
}

export function templateUnavailableDetail(template: Template): string | null {
	const [reason] = template.availability.reasons;
	return reason ? UNAVAILABLE_REASON_DETAIL[reason] : null;
}

export function matchesTemplate(template: Template, search: string): boolean {
	return matchesSearch(search, [
		template.presentation.name,
		template.presentation.tagline,
		...template.presentation.tags,
	]);
}

export function groupTemplates(
	templates: readonly Template[],
	category: TemplateCategoryView
): TemplateCategoryGroup[] {
	return CATEGORY_ORDER.filter(
		(entry) => category === ALL_CATEGORIES || entry === category
	)
		.map((entry) => ({
			category: entry,
			label: TEMPLATE_CATEGORY_LABEL[entry],
			templates: templates
				.filter((template) => template.presentation.category === entry)
				.toSorted(
					(left, right) =>
						Number(right.availability.available) -
							Number(left.availability.available) ||
						left.presentation.name.localeCompare(right.presentation.name)
				),
		}))
		.filter((group) => group.templates.length > 0);
}

export function templateCategoryOptions(
	templates: readonly Template[]
): ChipSwitchOption<TemplateCategoryView>[] {
	const present = new Set(
		templates.map((template) => template.presentation.category)
	);
	return [
		{ value: ALL_CATEGORIES, label: 'All' },
		...CATEGORY_ORDER.filter((category) => present.has(category)).map(
			(category) => ({
				value: category,
				label: TEMPLATE_CATEGORY_LABEL[category],
			})
		),
	];
}
