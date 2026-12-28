/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	BillingProfile,
	UpdateBillingProfile,
} from '@snapflow/api-client';
import {
	type DraftField,
	SchemaDraft,
} from '#lib/components/form/schema-draft.svelte.ts';
import {
	billingProfileBody,
	billingProfileSchema,
	billingProfileValues,
} from '#lib/features/billing/lib/overview/billing-profile.ts';

export type ProfileField = DraftField<typeof billingProfileSchema>;

export class BillingProfileDraft extends SchemaDraft<
	typeof billingProfileSchema,
	UpdateBillingProfile
> {
	constructor() {
		super(billingProfileSchema, billingProfileBody, billingProfileValues(null));
	}

	reset(profile: BillingProfile | null): void {
		this.rebase(billingProfileValues(profile));
	}

	adoptProfile(profile: BillingProfile | null): void {
		this.adopt(billingProfileValues(profile));
	}
}
