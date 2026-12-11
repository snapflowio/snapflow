/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type {
	TemplateInputValue,
	TemplateInputValues,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import { isTemplateConfidentialInput } from '@snapflow/schemas/template/utils/template-input.util';
import * as z from 'zod';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';

export function parseTemplateInputValues(
	schema: z.ZodType<Record<string, TemplateInputValue | undefined>>,
	values: TemplateInputValues | undefined
): TemplateInputValues {
	const result = schema.safeParse(values ?? {});
	if (!result.success) {
		throw new TemplateUnprocessableException(
			TemplateErrorCode.INPUTS_INVALID,
			z.prettifyError(result.error)
		);
	}
	const parsed: TemplateInputValues = {};
	for (const [name, value] of Object.entries(result.data)) {
		if (value !== undefined) parsed[name] = value;
	}
	return parsed;
}

export function publicTemplateInputValues(
	manifest: Pick<TemplateManifest, 'inputs'>,
	values: TemplateInputValues
): TemplateInputValues {
	const confidential = new Set(
		manifest.inputs.filter(isTemplateConfidentialInput).map(({ name }) => name)
	);
	return Object.fromEntries(
		Object.entries(values).filter(([name]) => !confidential.has(name))
	);
}
