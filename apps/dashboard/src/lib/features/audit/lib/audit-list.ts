/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AuditOrigin } from '@snapflow/schemas/audit/enums/audit-origin.enum';
import * as z from 'zod';
import { Path } from '#lib/routing/paths.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { resolve } from '$app/paths';
import { AUDIT_CATEGORIES } from './audit-event.ts';

export const AUDIT_EVENT_PARAM = 'event';
const AUDIT_ACTOR_PARAM = 'actor';
const AUDIT_API_KEY_PARAM = 'apiKey';

const dateParam = z
	.string()
	.refine((value) => !value || !Number.isNaN(Date.parse(value)))
	.catch('');

export const auditSearchSchema = z.object({
	search: z.string().catch(''),
	from: dateParam,
	to: dateParam,
	[AUDIT_ACTOR_PARAM]: searchParamArray(z.string()).catch([]),
	[AUDIT_API_KEY_PARAM]: searchParamArray(z.string()).catch([]),
	category: searchParamArray(z.enum(AUDIT_CATEGORIES)).catch([]),
	via: searchParamArray(z.enum(AuditOrigin)).catch([]),
});

function auditHref(param: string, id: string): string {
	return `${resolve(Path.AUDIT)}?${new URLSearchParams({ [param]: id })}`;
}

export function auditActorHref(actorId: string): string {
	return auditHref(AUDIT_ACTOR_PARAM, actorId);
}

export function auditApiKeyHref(apiKeyId: string): string {
	return auditHref(AUDIT_API_KEY_PARAM, apiKeyId);
}
