/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DECIMAL_STRING_PATTERN } from '@snapflow/schemas/common/constants/string-patterns.constants';
import {
	httpProtocolUrl,
	semver,
} from '@snapflow/schemas/common/fields/string.field';
import * as z from 'zod';
import {
	listEntries,
	type SettingField,
	type SettingFormat,
} from './setting-fields.ts';

export const HTTP_URL_FORMAT: SettingFormat = {
	schema: httpProtocolUrl,
	message: 'Enter an HTTP(S) URL',
};

export const IP_NETWORK_FORMAT: SettingFormat = {
	schema: z.union([z.cidrv4(), z.cidrv6()]),
	message: 'Enter one network per line as address/prefix',
};

export const RELEASE_VERSION_FORMAT: SettingFormat = {
	schema: semver,
	message: 'Enter a release version such as 1.4.0',
};

export const UUID_FORMAT: SettingFormat = {
	schema: z.uuid(),
	message: 'Enter an organization ID',
};

function matchesFormat(format: SettingFormat, value: string): boolean {
	return format.schema.safeParse(value).success;
}

type SettingSchema = z.ZodType<boolean | string, boolean | string>;

function fieldSchema(field: SettingField): SettingSchema {
	switch (field.kind) {
		case 'switch':
			return z.boolean();
		case 'quantity':
			return z
				.string()
				.trim()
				.regex(DECIMAL_STRING_PATTERN, 'Enter a whole number');
		case 'choice':
			return z.string().min(1, `Select a ${field.label.toLowerCase()}`);
		case 'list': {
			const { maximum, format } = field;
			return z
				.string()
				.refine(
					(value) => listEntries(value).length <= maximum,
					`Enter at most ${maximum} entries`
				)
				.refine(
					(value) =>
						listEntries(value).every((entry) => matchesFormat(format, entry)),
					format.message
				);
		}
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
