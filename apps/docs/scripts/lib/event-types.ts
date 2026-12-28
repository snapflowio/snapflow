/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WebhookSubscribableEventType } from '@snapflow/sdk';
import type { TextLine } from './page-text';
import { type Finding, Severity } from './report';
import { firstColumnCells } from './tables';

const EVENT_TYPE_HEADER = 'Event type';
const CODE_MARK = '`';
const FIRST_LINE = 1;

export function eventTypeFindings(
	path: string,
	prose: readonly TextLine[],
	rawLines: readonly string[]
): Finding[] {
	const finding = (line: number, message: string): Finding => ({
		path,
		line,
		rule: 'webhook-event-types',
		message,
		severity: Severity.ERROR,
	});
	const rows = firstColumnCells(prose, rawLines, EVENT_TYPE_HEADER).map(
		({ line, text }) => ({ line, type: text.replaceAll(CODE_MARK, '') })
	);
	const documented = new Set(rows.map(({ type }) => type));
	const subscribable: ReadonlySet<string> = new Set(
		Object.values(WebhookSubscribableEventType)
	);
	return [
		...[...subscribable.difference(documented)].map((type) =>
			finding(FIRST_LINE, `The event table has no row for "${type}".`)
		),
		...rows
			.filter(({ type }) => !subscribable.has(type))
			.map(({ line, type }) =>
				finding(line, `"${type}" is not an event type you can subscribe to.`)
			),
	];
}
