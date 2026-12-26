/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { glob } from 'node:fs/promises';
import { resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import {
	codeSampleFindings,
	type SnippetIndex,
	snippetIndex,
} from './lib/code-samples';
import { eventTypeFindings } from './lib/event-types';
import { frontmatterFindings } from './lib/frontmatter';
import { methodFindings } from './lib/methods';
import { parseFrontmatter, proseLines, readPageText } from './lib/page-text';
import { DOCS_ROOT, repoPath } from './lib/paths';
import { quotedMessageFindings } from './lib/quoted-messages';
import {
	errorCount,
	type Finding,
	printFindings,
	printLine,
} from './lib/report';

const PageKind = {
	PAGE: 'page',
	PARTIAL: 'partial',
	CHANGELOG: 'changelog',
} as const;

type PageKind = (typeof PageKind)[keyof typeof PageKind];

const PAGE_SETS: readonly { pattern: string; kind: PageKind }[] = [
	{ pattern: 'src/content/docs/**/*.{md,mdx}', kind: PageKind.PAGE },
	{ pattern: 'src/partials/**/*.{md,mdx}', kind: PageKind.PARTIAL },
	{ pattern: 'src/content/changelog/**/*.{md,mdx}', kind: PageKind.CHANGELOG },
];
const EXCLUDED_PAGES = ['src/content/docs/sdk/generated/**'];
const WEBHOOK_EVENTS_PAGE = resolve(
	DOCS_ROOT,
	'src/content/docs/organization/webhooks.mdx'
);
const FAILURE_EXIT_CODE = 1;

async function files(patterns: readonly string[]): Promise<string[]> {
	const found: string[] = [];
	for await (const file of glob([...patterns], {
		cwd: DOCS_ROOT,
		exclude: EXCLUDED_PAGES,
	})) {
		found.push(resolve(DOCS_ROOT, file));
	}
	return found;
}

async function pageFindings(
	file: string,
	kind: PageKind,
	snippets: SnippetIndex,
	release: boolean
): Promise<Finding[]> {
	const path = repoPath(file);
	const page = readPageText(file);
	const data = parseFrontmatter(page);
	const prose = proseLines(page);
	const isPage = kind === PageKind.PAGE;
	return [
		...(isPage ? await frontmatterFindings(path, data, release) : []),
		...(isPage
			? await quotedMessageFindings(path, prose, page.lines, data)
			: []),
		...(file === WEBHOOK_EVENTS_PAGE
			? eventTypeFindings(path, prose, page.lines)
			: []),
		...codeSampleFindings(path, prose, snippets),
		...methodFindings(path, prose, data, snippets),
	];
}

async function main(): Promise<void> {
	const { values } = parseArgs({
		options: { release: { type: 'boolean', default: false } },
	});
	const snippets = await snippetIndex();
	const findings: Finding[] = [];
	for (const { pattern, kind } of PAGE_SETS) {
		for (const file of await files([pattern])) {
			findings.push(
				...(await pageFindings(file, kind, snippets, values.release))
			);
		}
	}
	printFindings(findings);
	const errors = errorCount(findings);
	printLine(
		`Page check: ${errors} errors, ${findings.length - errors} report-only findings.`
	);
	if (errors > 0) {
		process.exitCode = FAILURE_EXIT_CODE;
	}
}

await main();
