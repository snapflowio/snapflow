/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomInt } from 'node:crypto';
import type { TemplateGeneratedInput } from '@snapflow/schemas/template/schemas/template-input.schema';
import { TEMPLATE_GENERATED_ALPHABETS } from '../constants/template-deployment.constants';

export function randomTemplateString(alphabet: string, length: number): string {
	return Array.from(
		{ length },
		() => alphabet[randomInt(alphabet.length)]
	).join('');
}

export function generateTemplateSecret(
	input: Pick<TemplateGeneratedInput, 'alphabet' | 'length'>
): string {
	return randomTemplateString(
		TEMPLATE_GENERATED_ALPHABETS[input.alphabet],
		input.length
	);
}
