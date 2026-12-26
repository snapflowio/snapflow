/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CatalogTemplate } from '../types/template-catalog.types';

export interface TemplateSearch {
	text: string | null;
	tags: ReadonlySet<string> | null;
	ids: ReadonlySet<string> | null;
}

const NAME_RANK = {
	PREFIX: 0,
	CONTAINS: 1,
	ELSEWHERE: 2,
} as const;

export function templateMatches(
	{ blueprint: { meta }, searchText }: CatalogTemplate,
	{ text, tags, ids }: TemplateSearch
): boolean {
	return (
		(ids === null || ids.has(meta.id)) &&
		(tags === null || meta.tags.some((tag) => tags.has(tag))) &&
		(text === null || searchText.includes(text))
	);
}

function nameRank(name: string, text: string | null): number {
	const lowerName = name.toLowerCase();
	if (text === null || lowerName.startsWith(text)) return NAME_RANK.PREFIX;
	return lowerName.includes(text) ? NAME_RANK.CONTAINS : NAME_RANK.ELSEWHERE;
}

export function compareTemplates(
	text: string | null
): (left: CatalogTemplate, right: CatalogTemplate) => number {
	return ({ blueprint: { meta: left } }, { blueprint: { meta: right } }) =>
		nameRank(left.name, text) - nameRank(right.name, text) ||
		left.name.localeCompare(right.name);
}
