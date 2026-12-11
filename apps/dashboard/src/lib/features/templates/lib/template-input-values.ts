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
	TemplateInput,
	TemplateInputValues,
} from '@snapflow/api-client';
import { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';
import {
	buildInputValuesSchema,
	type TemplateInputValuesOptions,
	templateInputValueSchema,
} from '@snapflow/schemas/template/utils/build-input-values-schema.util';
import type * as z from 'zod';

export const TEMPLATE_INPUT_QUERY_PREFIX = 'input.';

const INTEGER_PATTERN = /^-?\d+$/;
const BOOLEAN_TEXT = { TRUE: 'true', FALSE: 'false' } as const;
const CHOOSE_OPTION_MESSAGE = 'Choose an option';
const ENTER_VALUE_MESSAGE = 'Enter a value';

export type TemplateUserInput = Exclude<
	TemplateInput,
	{ kind: typeof TEMPLATE_INPUT_KIND.GENERATED }
>;

export type TemplateFormInputs = Record<string, string | boolean>;

export type TemplateInputSearch = Pick<URLSearchParams, 'get'>;

export interface TemplateInputIssue {
	input: string;
	message: string;
}

export function isTemplateUserInput(
	input: TemplateInput
): input is TemplateUserInput {
	return input.kind !== TEMPLATE_INPUT_KIND.GENERATED;
}

export function templateUserInputs(
	template: Pick<Template, 'inputs'>
): TemplateUserInput[] {
	return template.inputs.filter(isTemplateUserInput);
}

function formValue(
	input: TemplateUserInput,
	value: TemplateInputValues[string] | undefined
): string | boolean {
	if (input.kind === TEMPLATE_INPUT_KIND.BOOLEAN) {
		return typeof value === 'boolean' ? value : input.default;
	}
	return value === undefined ? '' : String(value);
}

function initialValue(
	input: TemplateUserInput
): TemplateInputValues[string] | undefined {
	return input.kind === TEMPLATE_INPUT_KIND.SECRET ? undefined : input.default;
}

export function defaultTemplateFormInputs(
	template: Pick<Template, 'inputs'>
): TemplateFormInputs {
	return Object.fromEntries(
		templateUserInputs(template).map((input) => [
			input.name,
			formValue(input, initialValue(input)),
		])
	);
}

export function currentTemplateFormInputs(
	template: Pick<Template, 'inputs'>,
	current: TemplateInputValues
): TemplateFormInputs {
	return Object.fromEntries(
		templateUserInputs(template).map((input) => [
			input.name,
			formValue(input, current[input.name] ?? initialValue(input)),
		])
	);
}

function typedValue(
	input: TemplateUserInput,
	value: string | boolean | undefined
): TemplateInputValues[string] | undefined {
	if (typeof value === 'boolean' || value === undefined) return value;
	const trimmed = value.trim();
	if (input.kind === TEMPLATE_INPUT_KIND.NUMBER) {
		if (trimmed === '') return undefined;
		return INTEGER_PATTERN.test(trimmed) ? Number(trimmed) : trimmed;
	}
	if (input.kind === TEMPLATE_INPUT_KIND.BOOLEAN) {
		if (trimmed === BOOLEAN_TEXT.TRUE) return true;
		return trimmed === BOOLEAN_TEXT.FALSE ? false : trimmed;
	}
	if (input.kind === TEMPLATE_INPUT_KIND.TEXT) return value;
	return value === '' ? undefined : value;
}

export function templateInputValues(
	template: Pick<Template, 'inputs'>,
	form: TemplateFormInputs,
	changedOnly?: TemplateInputValues
): TemplateInputValues {
	const values: TemplateInputValues = {};
	for (const input of templateUserInputs(template)) {
		const value = typedValue(input, form[input.name]);
		if (value === undefined) continue;
		if (changedOnly && changedOnly[input.name] === value) continue;
		values[input.name] = value;
	}
	return values;
}

export function prefilledTemplateFormInputs(
	template: Pick<Template, 'inputs'>,
	search: TemplateInputSearch
): TemplateFormInputs {
	const prefilled: TemplateFormInputs = {};
	for (const input of templateUserInputs(template)) {
		const text = search.get(`${TEMPLATE_INPUT_QUERY_PREFIX}${input.name}`);
		if (text === null || input.kind === TEMPLATE_INPUT_KIND.SECRET) continue;
		const value = typedValue(input, text);
		if (templateInputValueSchema(input).safeParse(value).success) {
			prefilled[input.name] = formValue(input, value);
		}
	}
	return prefilled;
}

function lengthMessage(minimum: number, maximum: number): string {
	return minimum > 0
		? `Use ${minimum} to ${maximum} characters`
		: `Use at most ${maximum} characters`;
}

function issueMessage(
	input: TemplateUserInput,
	issue: z.core.$ZodIssue
): string {
	if (input.kind === TEMPLATE_INPUT_KIND.NUMBER) {
		return `Enter a whole number from ${input.minimum} to ${input.maximum}`;
	}
	if (input.kind === TEMPLATE_INPUT_KIND.ENUM) return CHOOSE_OPTION_MESSAGE;
	if (input.kind === TEMPLATE_INPUT_KIND.BOOLEAN) return issue.message;
	if (issue.code === 'invalid_type') return ENTER_VALUE_MESSAGE;
	if (
		input.kind === TEMPLATE_INPUT_KIND.TEXT &&
		input.pattern &&
		issue.code === 'invalid_format'
	) {
		return input.pattern.message;
	}
	return lengthMessage(input.minLength, input.maxLength);
}

export function templateInputIssues(
	template: Pick<Template, 'inputs'>,
	form: TemplateFormInputs,
	options?: TemplateInputValuesOptions
): TemplateInputIssue[] {
	const result = buildInputValuesSchema(template, options).safeParse(
		templateInputValues(template, form)
	);
	if (result.success) return [];
	const inputs = new Map(
		templateUserInputs(template).map((input) => [input.name, input])
	);
	return result.error.issues.flatMap((issue) => {
		const name = issue.path[0];
		const input = typeof name === 'string' ? inputs.get(name) : undefined;
		return input
			? [{ input: input.name, message: issueMessage(input, issue) }]
			: [];
	});
}

export function hasTemplateCredentials(
	template: Pick<Template, 'inputs'>
): boolean {
	return template.inputs.some(
		(input) =>
			(input.kind === TEMPLATE_INPUT_KIND.SECRET ||
				input.kind === TEMPLATE_INPUT_KIND.GENERATED) &&
			input.reveal
	);
}
