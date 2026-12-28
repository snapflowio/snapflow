/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import process from 'node:process';
import { SDK_PAGE_SOURCES } from '../src/config/sdk-pages';
import { CONTENT_DOCS_DIRECTORY, repoPath } from './lib/paths';
import {
	errorCount,
	type Finding,
	printFindings,
	printLine,
	Severity,
} from './lib/report';
import { exportedSdkClasses, type SdkClass } from './lib/sdk-classes';
import {
	type ShadowedSdkModel,
	shadowedSdkModels,
	type UnexportedSdkModel,
	unexportedSdkModels,
} from './lib/sdk-models';
import { loadSdkProgram, SDK_SOURCE_ROOT } from './lib/sdk-program';

const PAGE_EXTENSIONS = ['.mdx', '.md'] as const;
const MEMBER_HEADING = /^###\s+`([^`(]+)(?:\(|`)/;
const FIRST_LINE = 1;
const FAILURE_EXIT_CODE = 1;

const SOURCE_OWNERS = Object.entries(SDK_PAGE_SOURCES)
	.flatMap(([pageId, sources]) => sources.map((source) => ({ pageId, source })))
	.toSorted((left, right) => right.source.length - left.source.length);

function ownerPage(sdkClass: SdkClass): string | undefined {
	const source = relative(SDK_SOURCE_ROOT, sdkClass.sourceFile);
	return SOURCE_OWNERS.find((owner) =>
		owner.source.endsWith('/')
			? source.startsWith(owner.source)
			: source === owner.source
	)?.pageId;
}

function pageFile(pageId: string): string | undefined {
	return PAGE_EXTENSIONS.map((extension) =>
		resolve(CONTENT_DOCS_DIRECTORY, `${pageId}${extension}`)
	).find((path) => existsSync(path));
}

function documentedMembers(path: string): ReadonlySet<string> {
	return new Set(
		readFileSync(path, 'utf8')
			.split('\n')
			.flatMap((line) => {
				const name = MEMBER_HEADING.exec(line)?.[1];
				return name ? [name.trim()] : [];
			})
	);
}

function error(path: string, rule: string, message: string): Finding {
	return { path, line: FIRST_LINE, rule, message, severity: Severity.ERROR };
}

function classFindings(sdkClass: SdkClass): Finding[] {
	const pageId = ownerPage(sdkClass);
	if (!pageId) {
		return [
			error(
				repoPath(sdkClass.sourceFile),
				'sdk-class-unowned',
				`${sdkClass.name} is on no page. Add its source to SDK_PAGE_SOURCES in apps/docs/src/config/sdk-pages.ts.`
			),
		];
	}
	const path = pageFile(pageId);
	if (!path) {
		return [
			error(
				repoPath(resolve(CONTENT_DOCS_DIRECTORY, pageId)),
				'sdk-page-missing',
				`Page ${pageId} documents ${sdkClass.name} but does not exist.`
			),
		];
	}
	const documented = documentedMembers(path);
	return sdkClass.members
		.filter(({ name }) => !documented.has(name))
		.map(({ name, kind }) =>
			error(
				repoPath(path),
				'sdk-member-undocumented',
				`${sdkClass.name}.${name} has no "### \`${kind === 'method' ? `${name}(` : name}" heading.`
			)
		);
}

function modelFinding(model: UnexportedSdkModel): Finding {
	return error(
		repoPath(model.exportList),
		'sdk-model-unexported',
		`${model.name} is part of the public SDK types through ${model.usedBy} but is not exported. Add it to this export list.`
	);
}

function shadowFinding(model: ShadowedSdkModel): Finding {
	return error(
		repoPath(model.exportList),
		'sdk-model-shadowed',
		`${model.name} is hidden by another SDK export of the same name. Export it under another name, such as ${model.name}Info.`
	);
}

const program = loadSdkProgram();
const memberFindings = exportedSdkClasses(program).flatMap(classFindings);
const modelFindings = [
	...unexportedSdkModels(program).map(modelFinding),
	...shadowedSdkModels(program).map(shadowFinding),
];
printFindings([...memberFindings, ...modelFindings]);
const missingMembers = errorCount(memberFindings);
const missingModels = errorCount(modelFindings);
printLine(
	`SDK coverage: ${missingMembers} members undocumented, ${missingModels} models not exported or hidden.`
);
if (missingMembers + missingModels > 0) {
	process.exitCode = FAILURE_EXIT_CODE;
}
