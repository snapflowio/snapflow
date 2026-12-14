/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	Template,
	TemplateDeploymentEnvVariable,
	TemplateEnvVariableRequest,
} from '@snapflow/api-client';
import {
	TEMPLATE_ENV_NAME_PATTERN,
	TEMPLATE_LIMITS,
	TEMPLATE_RESERVED_ENV_PREFIX,
} from '@snapflow/schemas/template/constants/template.constants';
import { isReservedTemplateEnvName } from '@snapflow/schemas/template/schemas/template-fields.schema';
import * as z from 'zod';
import {
	filledRows,
	keyValueEntrySchema,
} from '#lib/components/form/key-value-rows.ts';

export const templateEnvFieldsSchema = z.object({
	env: z.array(keyValueEntrySchema),
	secretEnv: z.array(keyValueEntrySchema),
});

export type TemplateEnvFormValues = z.output<typeof templateEnvFieldsSchema>;

export type TemplateEnvField = keyof TemplateEnvFormValues;

export interface TemplateEnvIssue {
	readonly field: TemplateEnvField;
	readonly message: string;
}

interface EnvRow {
	readonly field: TemplateEnvField;
	readonly name: string;
	readonly value: string;
}

export const TEMPLATE_ENV_FIELDS = [
	'env',
	'secretEnv',
] as const satisfies readonly TemplateEnvField[];

function envRows(values: TemplateEnvFormValues): EnvRow[] {
	return TEMPLATE_ENV_FIELDS.flatMap((field) =>
		filledRows(values[field]).map(({ key, value }) => ({
			field,
			name: key.trim(),
			value,
		}))
	);
}

function rowIssue(
	row: EnvRow,
	taken: ReadonlySet<string>,
	templateNames: ReadonlySet<string>,
	storedSecrets: ReadonlySet<string>
): string | null {
	if (row.name === '') return 'Every variable needs a name';
	if (!TEMPLATE_ENV_NAME_PATTERN.test(row.name)) {
		return `${row.name} is not a valid name; use letters, digits and underscores`;
	}
	if (isReservedTemplateEnvName(row.name)) {
		return `Names starting with ${TEMPLATE_RESERVED_ENV_PREFIX} are reserved`;
	}
	if (templateNames.has(row.name))
		return `The template already sets ${row.name}`;
	if (taken.has(row.name)) return `${row.name} is set twice`;
	if (row.value.length > TEMPLATE_LIMITS.envValueLength) {
		return `Keep ${row.name} under ${TEMPLATE_LIMITS.envValueLength} characters`;
	}
	if (
		row.field === 'secretEnv' &&
		row.value === '' &&
		!storedSecrets.has(row.name)
	) {
		return `Set a value for ${row.name}`;
	}
	return null;
}

export function templateEnvIssues(
	template: Pick<Template, 'envNames'>,
	values: TemplateEnvFormValues,
	storedSecrets: ReadonlySet<string> = new Set()
): TemplateEnvIssue[] {
	const rows = envRows(values);
	const templateNames = new Set(template.envNames);
	const taken = new Set<string>();
	const issues: TemplateEnvIssue[] = [];
	for (const row of rows) {
		const message = rowIssue(row, taken, templateNames, storedSecrets);
		if (message !== null) issues.push({ field: row.field, message });
		taken.add(row.name);
	}
	if (rows.length > TEMPLATE_LIMITS.envVariables) {
		issues.push({
			field: 'env',
			message: `Use at most ${TEMPLATE_LIMITS.envVariables} variables`,
		});
	}
	return issues;
}

export function defaultTemplateEnvValues(
	variables: readonly TemplateDeploymentEnvVariable[] = []
): TemplateEnvFormValues {
	return {
		env: variables
			.filter(({ secret }) => !secret)
			.map(({ name, value }) => ({ key: name, value: value ?? '' })),
		secretEnv: variables
			.filter(({ secret }) => secret)
			.map(({ name }) => ({ key: name, value: '' })),
	};
}

export function storedTemplateSecretNames(
	variables: readonly TemplateDeploymentEnvVariable[]
): Set<string> {
	return new Set(
		variables.filter(({ secret }) => secret).map(({ name }) => name)
	);
}

export function toTemplateEnvRequest(
	values: TemplateEnvFormValues
): TemplateEnvVariableRequest[] {
	return envRows(values).map(({ field, name, value }) =>
		field === 'secretEnv'
			? { name, secret: true, value: value === '' ? undefined : value }
			: { name, secret: false, value }
	);
}

export function templateEnvChanged(
	values: TemplateEnvFormValues,
	variables: readonly TemplateDeploymentEnvVariable[]
): boolean {
	const requested = toTemplateEnvRequest(values);
	const stored = toTemplateEnvRequest(defaultTemplateEnvValues(variables));
	return (
		requested.length !== stored.length ||
		requested.some((variable, index) => {
			const current = stored[index];
			return (
				current === undefined ||
				variable.name !== current.name ||
				variable.secret !== current.secret ||
				variable.value !== current.value
			);
		})
	);
}
