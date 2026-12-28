/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CreateApiKey } from '@snapflow/api-client';
import { apiKeyNameSchema } from '@snapflow/schemas/auth/constants/identity.constants';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import * as z from 'zod';
import type { ChipRadioCard } from '#lib/components/ui/chip/chip-radio-cards.svelte';
import { isProjectCredentialScope } from '#lib/features/organizations/lib/api-key-permissions.ts';
import { permissionKeysToRecord } from '#lib/features/organizations/lib/organization-resources.ts';
import { pluralize } from '#lib/utils/text.ts';

export const API_KEY_VARIABLE = 'SNAPFLOW_API_KEY';
const NEVER_EXPIRES = 'never';
export const EXPIRATION_OPTIONS = [
	{ value: '30', label: '30 days' },
	{ value: '90', label: '90 days' },
	{ value: '365', label: '1 year' },
	{ value: NEVER_EXPIRES, label: 'Never' },
] as const;
const DEFAULT_EXPIRATION = EXPIRATION_OPTIONS[1].value;

const ApiKeyAccess = { Full: 'full', Restricted: 'restricted' } as const;
type ApiKeyAccess = (typeof ApiKeyAccess)[keyof typeof ApiKeyAccess];

const ALL_PROJECTS_LABEL = 'All projects';
const FULL_ACCESS_LABEL = 'Full access';

export const ProjectScope = { All: 'all', Selected: 'selected' } as const;
export type ProjectScope = (typeof ProjectScope)[keyof typeof ProjectScope];

export function accessOptions(
	projectScoped: boolean
): readonly ChipRadioCard<ApiKeyAccess>[] {
	return [
		{
			value: ApiKeyAccess.Full,
			title: FULL_ACCESS_LABEL,
			meta: projectScoped
				? 'Everything you can do in the chosen projects'
				: 'Everything you can do in this organization',
		},
		{
			value: ApiKeyAccess.Restricted,
			title: 'Restricted',
			meta: 'Only the permissions you pick',
		},
	];
}

export const PROJECT_SCOPE_OPTIONS: readonly ChipRadioCard<ProjectScope>[] = [
	{
		value: ProjectScope.All,
		title: ALL_PROJECTS_LABEL,
		meta: 'The key reaches every project, now and future',
	},
	{
		value: ProjectScope.Selected,
		title: 'Selected projects',
		meta: 'Limit the key to chosen projects',
	},
];

export const createApiKeySchema = z
	.object({
		name: apiKeyNameSchema,
		expiration: z.string(),
		access: z.enum(ApiKeyAccess),
		scopes: z.array(z.string()),
		projectScope: z.enum(ProjectScope),
		projects: z.array(z.string()),
	})
	.refine(
		(values) => values.access === ApiKeyAccess.Full || values.scopes.length > 0,
		{ message: 'Select at least one permission', path: ['scopes'] }
	)
	.refine(
		(values) =>
			values.projectScope === ProjectScope.All || values.projects.length > 0,
		{ message: 'Select at least one project', path: ['projects'] }
	);

export type CreateApiKeyValues = z.infer<typeof createApiKeySchema>;

export const DEFAULT_API_KEY_VALUES: CreateApiKeyValues = {
	name: '',
	expiration: DEFAULT_EXPIRATION,
	access: ApiKeyAccess.Full,
	scopes: [],
	projectScope: ProjectScope.All,
	projects: [],
};

export interface ApiKeyReview {
	name: string;
	expires: string;
	projects: string;
	permissions: string;
}

export function isRestricted(values: CreateApiKeyValues): boolean {
	return values.access === ApiKeyAccess.Restricted;
}

export function isProjectScoped(values: CreateApiKeyValues): boolean {
	return values.projectScope === ProjectScope.Selected;
}

function grantedScopes(
	values: CreateApiKeyValues,
	allScopes: readonly string[]
): readonly string[] {
	if (isRestricted(values)) return values.scopes;
	return isProjectScoped(values)
		? allScopes.filter(isProjectCredentialScope)
		: allScopes;
}

export function permissionSummary(scopes: readonly string[]): string {
	const resources = Object.keys(permissionKeysToRecord(scopes)).length;
	return `${pluralize(scopes.length, 'permission')} across ${pluralize(resources, 'resource')}`;
}

export function accessSummary(values: CreateApiKeyValues): string {
	const projects = isProjectScoped(values)
		? pluralize(values.projects.length, 'project')
		: ALL_PROJECTS_LABEL;
	const permissions = isRestricted(values)
		? pluralize(values.scopes.length, 'permission')
		: FULL_ACCESS_LABEL;
	return `${projects} · ${permissions}`;
}

export function toCreateApiKeyBody(
	values: CreateApiKeyValues,
	allScopes: readonly string[]
): CreateApiKey {
	return {
		name: values.name.trim(),
		expiresIn:
			values.expiration === NEVER_EXPIRES
				? undefined
				: Number(values.expiration) * SECONDS_PER_DAY,
		permissions: permissionKeysToRecord(grantedScopes(values, allScopes)),
		projectIds: isProjectScoped(values) ? values.projects : undefined,
	};
}

export function toApiKeyReview(
	values: CreateApiKeyValues,
	allScopes: readonly string[]
): ApiKeyReview {
	const expiration = EXPIRATION_OPTIONS.find(
		(option) => option.value === values.expiration
	);
	return {
		name: values.name.trim(),
		expires: expiration?.label ?? values.expiration,
		projects: isProjectScoped(values)
			? pluralize(values.projects.length, 'project')
			: ALL_PROJECTS_LABEL,
		permissions: permissionSummary(grantedScopes(values, allScopes)),
	};
}
