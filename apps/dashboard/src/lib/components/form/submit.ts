/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AnyFieldLikeMeta,
	type AnyFieldLikeMetaBase,
	revalidateLogic,
	type Updater,
	type ValidationLogicFn,
} from '@tanstack/svelte-form';
import type { EventHandler } from 'svelte/elements';
import type { ApiFieldErrors } from '#lib/api/errors/api-field-errors.ts';
import { focusFirstInvalidField } from './focus-first-invalid-field.ts';

interface SubmittableForm {
	handleSubmit: () => unknown;
}

interface ServerErrorForm<Field extends string> {
	getFieldMeta: (field: Field) => AnyFieldLikeMeta | undefined;
	setFieldMeta: (field: Field, updater: Updater<AnyFieldLikeMetaBase>) => void;
	setErrorMap(errorMap: { onServer?: unknown }): void;
}

export function formSubmitHandler(
	form: SubmittableForm
): EventHandler<SubmitEvent, HTMLFormElement> {
	return async (event) => {
		const { currentTarget } = event;
		event.preventDefault();
		event.stopPropagation();
		await form.handleSubmit();
		focusFirstInvalidField(currentTarget);
	};
}

export async function submitMutation(
	submit: () => Promise<unknown>
): Promise<boolean> {
	try {
		await submit();
		return true;
	} catch {
		return false;
	}
}

const revalidateOnChange = revalidateLogic();

export const keepServerErrorsOnBlur: ValidationLogicFn = (props) =>
	props.event.type === 'blur'
		? props.runValidation({ validators: [], form: props.form })
		: revalidateOnChange(props);

export function setServerFieldErrors<Field extends string>(
	form: ServerErrorForm<Field>,
	errors: ApiFieldErrors<Field>
): void {
	for (const field of Object.keys(errors) as Field[]) {
		if (!form.getFieldMeta(field)) continue;
		form.setFieldMeta(field, (meta) => ({ ...meta, isTouched: true }));
	}
	form.setErrorMap({ onServer: { fields: errors } });
}
