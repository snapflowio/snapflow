/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	isPageMethodId,
	MINIMUM_PAGE_METHODS,
} from '../../src/config/page-methods';
import type { Audience, PageType } from '../../src/config/page-types';
import type { SnippetIndex } from './code-samples';
import type { TextLine } from './page-text';
import { type Finding, Severity } from './report';

const METHOD_PAGE_TYPES: ReadonlySet<string> = new Set<PageType>([
	'quickstart',
	'guide',
]);
const METHOD_AUDIENCES: ReadonlySet<string> = new Set<Audience>([
	'customer',
	'both',
]);
const METHODS_OPENING = /^\s*<Methods\s*>\s*$/;
const METHODS_CLOSING = /^\s*<\/Methods>\s*$/;
const METHOD_OPENING = /^\s*<Method(?:\s[^>]*)?>\s*$/;
const SLOT_ATTRIBUTE = /\bslot="([^"]*)"/;
const CODE_SAMPLE_ID = /<CodeSample\s[^>]*?\bid="([^"]+)"/;
const DASHBOARD_PATH =
	/\*\*[^*]+\*\*\s*>\s*\*\*[^*]+\*\*|\bin the dashboard\b/i;
const SDK_ONLY_NOTE = /\bonly do this with the SDK\b/i;
const DASHBOARD_ONLY_NOTE =
	/\bonly\b[^.]*\bin the dashboard\b|\bin the dashboard only\b/i;
const FIRST_LINE = 1;

interface MethodUse {
	sdkCodeOutside: boolean;
	dashboardStepsOutside: boolean;
	sdkOnlyNote: boolean;
	dashboardOnlyNote: boolean;
	groups: number;
}

interface MethodScan {
	readonly findings: Finding[];
	readonly use: MethodUse;
	groupLine: number | undefined;
	methods: number;
}

type Report = (line: number, rule: string, message: string) => Finding;

function isSdkSample(text: string, snippets: SnippetIndex): boolean {
	const id = CODE_SAMPLE_ID.exec(text)?.[1];
	return id !== undefined && (snippets.get(id)?.languages.size ?? 0) > 0;
}

function closeGroup(scan: MethodScan, error: Report): void {
	if (scan.groupLine !== undefined && scan.methods < MINIMUM_PAGE_METHODS) {
		scan.findings.push(
			error(
				scan.groupLine,
				'methods-structure',
				`<Methods> has ${scan.methods} <Method> children (at least ${MINIMUM_PAGE_METHODS}).`
			)
		);
	}
	scan.groupLine = undefined;
}

function openMethod(
	scan: MethodScan,
	{ line, text }: TextLine,
	error: Report
): void {
	const slot = SLOT_ATTRIBUTE.exec(text)?.[1];
	if (scan.groupLine === undefined) {
		scan.findings.push(
			error(line, 'methods-structure', '<Method> outside <Methods>.')
		);
	} else if (slot === undefined || !isPageMethodId(slot)) {
		scan.findings.push(
			error(
				line,
				'methods-structure',
				`<Method> has an unknown slot "${slot ?? ''}".`
			)
		);
	} else {
		scan.methods += 1;
	}
}

function scanLine(
	scan: MethodScan,
	prose: TextLine,
	snippets: SnippetIndex,
	error: Report
): void {
	const { line, text } = prose;
	scan.use.sdkOnlyNote ||= SDK_ONLY_NOTE.test(text);
	scan.use.dashboardOnlyNote ||= DASHBOARD_ONLY_NOTE.test(text);
	if (METHODS_OPENING.test(text)) {
		scan.groupLine = line;
		scan.methods = 0;
		scan.use.groups += 1;
	} else if (METHODS_CLOSING.test(text)) {
		closeGroup(scan, error);
	} else if (METHOD_OPENING.test(text)) {
		openMethod(scan, prose, error);
	} else if (scan.groupLine === undefined) {
		scan.use.sdkCodeOutside ||= isSdkSample(text, snippets);
		scan.use.dashboardStepsOutside ||= DASHBOARD_PATH.test(text);
	}
}

function scanMethods(
	prose: readonly TextLine[],
	snippets: SnippetIndex,
	error: Report
): MethodScan {
	const scan: MethodScan = {
		findings: [],
		use: {
			sdkCodeOutside: false,
			dashboardStepsOutside: false,
			sdkOnlyNote: false,
			dashboardOnlyNote: false,
			groups: 0,
		},
		groupLine: undefined,
		methods: 0,
	};
	for (const line of prose) scanLine(scan, line, snippets, error);
	return scan;
}

function coverageFindings(use: MethodUse, report: Report): Finding[] {
	if (use.groups > 0) return [];
	if (use.sdkCodeOutside && use.dashboardStepsOutside) {
		return [
			report(
				FIRST_LINE,
				'methods-not-used',
				'How-to page shows dashboard steps and SDK code apart. Put each task in <Methods> with one <Method> per way.'
			),
		];
	}
	if (use.sdkCodeOutside && !use.sdkOnlyNote) {
		return [
			report(
				FIRST_LINE,
				'sdk-without-dashboard',
				'How-to page has SDK code but no dashboard steps. Add them in <Methods> if the dashboard can do this task.'
			),
		];
	}
	if (use.dashboardStepsOutside && !use.dashboardOnlyNote) {
		return [
			report(
				FIRST_LINE,
				'dashboard-without-sdk',
				'How-to page has dashboard steps but no SDK code. Add a CodeSample in <Methods> if the SDK can do this task.'
			),
		];
	}
	return [];
}

export function methodFindings(
	path: string,
	prose: readonly TextLine[],
	data: Readonly<Record<string, unknown>>,
	snippets: SnippetIndex
): Finding[] {
	const finding =
		(severity: Finding['severity']): Report =>
		(line, rule, message) => ({ path, line, rule, message, severity });
	const { findings, use } = scanMethods(
		prose,
		snippets,
		finding(Severity.ERROR)
	);
	const isProcedural =
		METHOD_PAGE_TYPES.has(String(data.type)) &&
		METHOD_AUDIENCES.has(String(data.audience));
	return isProcedural
		? [...findings, ...coverageFindings(use, finding(Severity.REPORT))]
		: findings;
}
