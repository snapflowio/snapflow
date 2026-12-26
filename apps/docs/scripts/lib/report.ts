/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import process from 'node:process';

export const Severity = {
	ERROR: 'error',
	REPORT: 'report',
} as const;

export type Severity = (typeof Severity)[keyof typeof Severity];

export interface Finding {
	readonly path: string;
	readonly line: number;
	readonly rule: string;
	readonly message: string;
	readonly severity: Severity;
}

function compareFindings(left: Finding, right: Finding): number {
	return left.path.localeCompare(right.path) || left.line - right.line;
}

export function printLine(text: string): void {
	process.stdout.write(`${text}\n`);
}

export function printFindings(findings: readonly Finding[]): void {
	for (const finding of findings.toSorted(compareFindings)) {
		const rule =
			finding.severity === Severity.REPORT
				? `${finding.severity}/${finding.rule}`
				: finding.rule;
		printLine(`${finding.path}:${finding.line} ${rule} ${finding.message}`);
	}
}

export function errorCount(findings: readonly Finding[]): number {
	return findings.filter(({ severity }) => severity === Severity.ERROR).length;
}
