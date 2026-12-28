/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { semver } from '@snapflow/schemas/common/fields/string.field';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';
import type { SettingField, SettingFormat } from './setting-fields.ts';

export const RELEASE_VERSION_FORMAT: SettingFormat = {
	schema: semver,
	message: 'Enter a release version such as 1.4.0',
};

function matchesFormat(format: SettingFormat, value: string): boolean {
	return format.schema.safeParse(value).success;
}

type SettingSchema = z.ZodType<string, string>;

function fieldSchema(field: SettingField): SettingSchema {
	switch (field.kind) {
		case 'quantity':
			return wholeNumberText();
		case 'choice':
			return z.string().min(1, `Select a ${field.label.toLowerCase()}`);
		case 'text': {
			const text = field.optional
				? z.string().trim()
				: z.string().trim().min(1, `${field.label} is required`);
			const { format } = field;
			return format
				? text.refine(
						(value) => value.length === 0 || matchesFormat(format, value),
						format.message
					)
				: text;
		}
	}
}

export function settingFormSchema(fields: readonly SettingField[]) {
	return z.object(
		Object.fromEntries(fields.map((field) => [field.name, fieldSchema(field)]))
	);
}
