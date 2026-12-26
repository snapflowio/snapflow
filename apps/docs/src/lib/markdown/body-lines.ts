/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const LINE_BREAK = '\n';

const FENCE_OPENING = /^ {0,3}(`{3,}|~{3,})/;
const MODULE_STATEMENT = /^(?:import|export)\s/;

export interface BodyLine {
	readonly text: string;
	readonly fenced: boolean;
}

function closesFence(line: string, fence: string): boolean {
	const marker = FENCE_OPENING.exec(line)?.[1];
	return (
		marker !== undefined &&
		marker[0] === fence[0] &&
		marker.length >= fence.length &&
		line.trim() === marker
	);
}

export function isBlank({ text }: BodyLine): boolean {
	return text.trim() === '';
}

export function bodyLines(body: string): BodyLine[] {
	let fence: string | null = null;
	return body.split(LINE_BREAK).map((text) => {
		if (fence !== null) {
			if (closesFence(text, fence)) fence = null;
			return { text, fenced: true };
		}
		fence = FENCE_OPENING.exec(text)?.[1] ?? null;
		return { text, fenced: fence !== null };
	});
}

export function joinLines(lines: readonly BodyLine[]): string {
	return lines.map(({ text }) => text).join(LINE_BREAK);
}

export function withoutModuleStatements(lines: BodyLine[]): BodyLine[] {
	let inModule = false;
	return lines.filter((line) => {
		if (line.fenced) return true;
		inModule = inModule ? !isBlank(line) : MODULE_STATEMENT.test(line.text);
		return !inModule;
	});
}

export function expandUnfencedLines(
	body: string,
	expand: (text: string) => string | undefined
): string {
	return bodyLines(body)
		.map(({ text, fenced }) => (fenced ? text : (expand(text) ?? text)))
		.join(LINE_BREAK);
}
