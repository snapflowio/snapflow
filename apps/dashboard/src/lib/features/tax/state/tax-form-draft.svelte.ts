/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	HostTaxProfile,
	HostTaxProfileSubmission,
	TaxFormKind,
} from '@snapflow/api-client';
import { apiFieldErrors } from '#lib/api/errors/api-field-errors.ts';
import { SchemaDraft } from '#lib/components/form/schema-draft.svelte.ts';
import {
	TAX_FORM_SECRET_DEFAULTS,
	type TaxFormField,
	taxFormBody,
	taxFormProperties,
	taxFormSchema,
	taxFormValues,
} from '#lib/features/tax/lib/tax-form.ts';

export class TaxFormDraft extends SchemaDraft<
	typeof taxFormSchema,
	HostTaxProfileSubmission
> {
	constructor(profile: HostTaxProfile) {
		super(taxFormSchema, taxFormBody, taxFormValues(profile));
	}

	readonly formKind = (): TaxFormKind => this.values.formKind;

	chooseForm = (kind: TaxFormKind): void => {
		if (kind === this.values.formKind) return;
		this.values = {
			...this.values,
			...TAX_FORM_SECRET_DEFAULTS,
			formKind: kind,
		};
	};

	rejectSubmission(error: unknown): readonly TaxFormField[] {
		return this.reject(
			apiFieldErrors(error, {
				properties: taxFormProperties(this.values.formKind),
			})
		);
	}
}
