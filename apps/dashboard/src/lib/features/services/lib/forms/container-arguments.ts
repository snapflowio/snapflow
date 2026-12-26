/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	formatCommandWords,
	parseCommandWords,
} from '@snapflow/schemas/common/utils/command-words.util';

export const ARGUMENT_ROWS = 3;
export const ARGUMENTS_HINT =
	'Separate arguments with spaces. Put quotes around one that contains spaces or line breaks.';

export function formatArguments(args: readonly string[] | null): string {
	return formatCommandWords(args ?? []);
}

export function parseArguments(text: string): string[] | null {
	const args = parseCommandWords(text);
	return args?.length ? args : null;
}
