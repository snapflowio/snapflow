/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateConsole } from '@snapflow/api-client';
import { TEMPLATE_CONSOLE_INPUT } from '@snapflow/schemas/template/constants/template.constants';
import { quote as quoteShellWords } from 'shell-quote';

export function templateConsoleCommand(
	definition: TemplateConsole | null | undefined,
	line: string
): string {
	if (!definition) return line;
	return quoteShellWords(
		definition.command.map((argument) =>
			argument === TEMPLATE_CONSOLE_INPUT ? line : argument
		)
	);
}
