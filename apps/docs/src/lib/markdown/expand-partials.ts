/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { partialSource } from '../partials/partial-sources';
import {
	bodyLines,
	expandUnfencedLines,
	joinLines,
	withoutModuleStatements,
} from './body-lines';
import { requiredAttribute, selfClosingTag } from './component-tags';

const COMPONENT = 'Partial';
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;

function partialBody(id: string, trail: readonly string[]): string {
	if (trail.includes(id)) {
		throw new Error(`Partial "${id}" includes itself: ${trail.join(' > ')}`);
	}
	const source = partialSource(id).replace(FRONTMATTER, '');
	const body = joinLines(withoutModuleStatements(bodyLines(source))).trim();
	return expandWithin(body, [...trail, id]);
}

function expandWithin(body: string, trail: readonly string[]): string {
	return expandUnfencedLines(body, (text) => {
		const tag = selfClosingTag(text, COMPONENT);
		return tag
			? partialBody(requiredAttribute(tag, 'id', COMPONENT), trail)
			: undefined;
	});
}

export function expandPartials(body: string): string {
	return expandWithin(body, []);
}
