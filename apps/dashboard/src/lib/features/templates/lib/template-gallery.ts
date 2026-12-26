/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateSummary, TemplateTag } from '@snapflow/api-client';
import * as z from 'zod';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { OrganizationPermission } from '#lib/features/organizations/lib/organization-permission.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';

export const TEMPLATE_PARAM = 'template';

export const TemplateScope = {
	All: 'all',
	Bookmarked: 'bookmarked',
} as const;

export type TemplateScope = (typeof TemplateScope)[keyof typeof TemplateScope];

export const TEMPLATE_SCOPE_OPTIONS = [
	{ value: TemplateScope.All, label: 'All' },
	{ value: TemplateScope.Bookmarked, label: 'Bookmarked' },
] as const satisfies readonly { value: TemplateScope; label: string }[];

const TEMPLATE_SCOPES: ReadonlySet<string> = new Set(
	Object.values(TemplateScope)
);

export function isTemplateScope(value: string): value is TemplateScope {
	return TEMPLATE_SCOPES.has(value);
}

export const templateGallerySearchSchema = z.object({
	search: z.string().catch(''),
	tag: searchParamArray(z.string()).catch([]),
	scope: z.enum(TemplateScope).catch(TemplateScope.All),
	[TEMPLATE_PARAM]: z.string().optional().catch(undefined),
});

export const FEATURED_TEMPLATE_IDS: readonly string[] = [
	'ghost',
	'n8n',
	'plausible',
	'uptime-kuma',
	'minio',
	'supabase',
	'nextcloud-aio',
	'gitea-postgres',
];

export const TEMPLATE_SEARCH_PLACEHOLDER = 'Search templates';

export const TEMPLATE_READ_PERMISSION: OrganizationPermission = {
	templates: ['read'],
};

export const TEMPLATE_DEPLOY_PERMISSION: OrganizationPermission = {
	templates: ['read'],
	services: ['write'],
	env_vars: ['write'],
	domains: ['write'],
};

export function featuredTemplates(
	templates: readonly TemplateSummary[]
): TemplateSummary[] {
	const byId = new Map(templates.map((template) => [template.id, template]));
	return FEATURED_TEMPLATE_IDS.flatMap((id) => byId.get(id) ?? []);
}

export function templateTagOptions(tags: readonly TemplateTag[]): ChipOption[] {
	return tags.map(({ name, templateCount }) => ({
		value: name,
		label: `${name} (${templateCount})`,
	}));
}
