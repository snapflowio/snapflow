/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { computeCommandScore } from 'bits-ui';

const WEAK_MATCH_SCORE = 0.05;

export interface RankableCommand {
	label: string;
	keywords?: readonly string[];
}

export function rankCommands<T extends RankableCommand>(
	commands: readonly T[],
	search: string
): T[] {
	const query = search.trim();
	if (!query) return [...commands];
	return commands
		.map((command, index) => ({
			command,
			index,
			score: computeCommandScore(command.label, query, [
				...(command.keywords ?? []),
			]),
		}))
		.filter((entry) => entry.score > WEAK_MATCH_SCORE)
		.sort((left, right) => right.score - left.score || left.index - right.index)
		.map((entry) => entry.command);
}
