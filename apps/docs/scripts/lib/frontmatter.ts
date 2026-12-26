/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { existsSync } from 'node:fs';
import { glob } from 'node:fs/promises';
import { resolve } from 'node:path';
import { REPO_ROOT } from './paths';
import { type Finding, Severity } from './report';

export const REQUIRED_FRONTMATTER = [
	'title',
	'description',
	'type',
	'audience',
	'sources',
	'status',
] as const;

const RELEASED_STATUS = 'verified';
const GLOB_CHARACTERS = /[*?[\]{}]/;
const FRONTMATTER_LINE = 1;

function isMissing(value: unknown): boolean {
	return (
		value === undefined ||
		value === null ||
		value === '' ||
		(Array.isArray(value) && value.length === 0)
	);
}

async function sourceExists(source: string): Promise<boolean> {
	if (!GLOB_CHARACTERS.test(source)) {
		return existsSync(resolve(REPO_ROOT, source));
	}
	for await (const match of glob(source, { cwd: REPO_ROOT })) {
		if (match) return true;
	}
	return false;
}

export async function frontmatterFindings(
	path: string,
	data: Readonly<Record<string, unknown>>,
	release: boolean
): Promise<Finding[]> {
	const finding = (rule: string, message: string): Finding => ({
		path,
		line: FRONTMATTER_LINE,
		rule,
		message,
		severity: Severity.ERROR,
	});
	const findings = REQUIRED_FRONTMATTER.filter((field) =>
		isMissing(data[field])
	).map((field) =>
		finding('frontmatter-missing', `Frontmatter has no "${field}".`)
	);
	const { sources, status } = data;
	if (sources !== undefined && !Array.isArray(sources)) {
		findings.push(
			finding('frontmatter-sources', '"sources" must be a list of repo paths.')
		);
	}
	for (const source of Array.isArray(sources) ? sources : []) {
		if (typeof source !== 'string' || !(await sourceExists(source))) {
			findings.push(
				finding(
					'source-missing',
					`Source "${String(source)}" matches no file in the repo.`
				)
			);
		}
	}
	if (release && status !== RELEASED_STATUS) {
		findings.push(
			finding(
				'status-not-verified',
				`Status is "${String(status)}"; release needs "${RELEASED_STATUS}".`
			)
		);
	}
	return findings;
}
