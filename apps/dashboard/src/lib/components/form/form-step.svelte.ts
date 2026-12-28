/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AnyFormApi,
	type StandardSchemaV1,
	type StandardSchemaV1Issue,
	standardSchemaValidators,
} from '@tanstack/svelte-form';
import type { EventHandler } from 'svelte/elements';
import { formSubmitHandler } from './submit.ts';

const STEP_SCHEMA_VENDOR = 'snapflow-form-step';
const STANDARD_SCHEMA_VERSION = 1;

interface SubmittableForm {
	handleSubmit: () => unknown;
}

interface FormStepValidatorProps<TValues> {
	value: TValues;
	formApi: AnyFormApi;
}

type StepFields<Step> = (step: Step, field: string) => boolean;

function issueField(issue: StandardSchemaV1Issue): string | null {
	const [segment] = issue.path ?? [];
	if (segment === undefined) return null;
	return String(typeof segment === 'object' ? segment.key : segment);
}

export class FormStep<Step extends string> {
	readonly #current: () => Step;
	readonly #includes: StepFields<Step>;
	#attempted = $state<Step | null>(null);

	constructor(current: () => Step, includes: StepFields<Step>) {
		this.#current = current;
		this.#includes = includes;
	}

	attempt = (): void => {
		this.#attempted = this.#current();
	};

	submitHandler = (
		form: SubmittableForm
	): EventHandler<SubmitEvent, HTMLFormElement> => {
		const submit = formSubmitHandler(form);
		return (event) => {
			this.attempt();
			return submit(event);
		};
	};

	validator =
		<TValues>(schema: StandardSchemaV1<TValues, unknown>) =>
		({ value, formApi }: FormStepValidatorProps<TValues>) =>
			standardSchemaValidators.validate(
				{ value, validationSource: 'form' },
				this.#scoped(schema, formApi)
			);

	#scoped<TValues>(
		schema: StandardSchemaV1<TValues, unknown>,
		formApi: AnyFormApi
	): StandardSchemaV1<TValues, unknown> {
		return {
			'~standard': {
				version: STANDARD_SCHEMA_VERSION,
				vendor: STEP_SCHEMA_VENDOR,
				validate: (value) => {
					const result = schema['~standard'].validate(value);
					if (result instanceof Promise || !result.issues) return result;
					const issues = result.issues.filter((issue) =>
						this.#reveals(issueField(issue), formApi)
					);
					return issues.length > 0 ? { issues } : { value };
				},
			},
		};
	}

	#reveals(field: string | null, formApi: AnyFormApi): boolean {
		const step = this.#current();
		if (field === null) return this.#attempted === step;
		if (!this.#includes(step, field)) return false;
		return (
			this.#attempted === step || Boolean(formApi.getFieldMeta(field)?.isDirty)
		);
	}
}
