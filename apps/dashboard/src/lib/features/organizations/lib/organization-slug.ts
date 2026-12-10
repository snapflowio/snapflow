/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RESERVED_ORGANIZATION_SLUG_PREFIXES } from '@snapflow/organization-access';
import {
	ORGANIZATION_SLUG_MAX_LENGTH,
	organizationSlugSchema as sharedOrganizationSlugSchema,
} from '@snapflow/schemas/auth/constants/identity.constants';
import * as z from 'zod';

const COMBINING_MARKS = /\p{M}/gu;
const NON_SLUG_CHARACTERS = /[^a-z0-9]+/g;
const EDGE_SEPARATORS = /^-+|-+$/g;
const SLUG_SEPARATOR = '-';

export function slugifyOrganizationName(name: string): string {
	return name
		.normalize('NFKD')
		.replace(COMBINING_MARKS, '')
		.toLowerCase()
		.replace(NON_SLUG_CHARACTERS, SLUG_SEPARATOR)
		.replace(EDGE_SEPARATORS, '')
		.slice(0, ORGANIZATION_SLUG_MAX_LENGTH)
		.replace(EDGE_SEPARATORS, '');
}

function hasReservedSlugPrefix(slug: string): boolean {
	return RESERVED_ORGANIZATION_SLUG_PREFIXES.some((prefix) =>
		slug.startsWith(prefix)
	);
}

export const organizationSlugSchema = z
	.string()
	.trim()
	.pipe(sharedOrganizationSlugSchema)
	.refine(
		(slug) => !hasReservedSlugPrefix(slug),
		`Slugs cannot start with ${RESERVED_ORGANIZATION_SLUG_PREFIXES.join(' or ')}`
	);
