/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CHANGELOG } from '../../config/changelog';
import {
	changelogDetails,
	changelogMonths,
	type PublishedChangelogEntry,
	publishedChangelog,
} from '../changelog/changelog-entries';
import { expandUnfencedLines, LINE_BREAK } from './body-lines';
import { selfClosingTag } from './component-tags';

const COMPONENT = 'ChangelogList';
const PARAGRAPH_BREAK = `${LINE_BREAK}${LINE_BREAK}`;

function entryMarkdown(entry: PublishedChangelogEntry): string {
	return [
		`### ${entry.data.title}`,
		changelogDetails(entry),
		(entry.body ?? '').trim(),
	]
		.filter(Boolean)
		.join(PARAGRAPH_BREAK);
}

async function changelogMarkdown(): Promise<string> {
	const months = changelogMonths(await publishedChangelog());
	if (months.length === 0) return CHANGELOG.EMPTY_MESSAGE;
	return months
		.map(({ label, entries }) =>
			[`## ${label}`, ...entries.map(entryMarkdown)].join(PARAGRAPH_BREAK)
		)
		.join(PARAGRAPH_BREAK);
}

export async function expandChangelog(body: string): Promise<string> {
	if (!body.includes(`<${COMPONENT}`)) return body;
	const markdown = await changelogMarkdown();
	return expandUnfencedLines(body, (text) =>
		selfClosingTag(text, COMPONENT) ? markdown : undefined
	);
}
