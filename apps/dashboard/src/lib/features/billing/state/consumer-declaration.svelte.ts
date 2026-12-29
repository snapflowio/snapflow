/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	AcceptableLegalAcceptanceKind,
	LegalDocumentKind,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	acceptImmediatePerformanceMutationOptions,
	legalAcceptancesQueryOptions,
} from '#lib/api/account/terms.ts';
import { billingProfileQueryOptions } from '#lib/api/billing/receipts.ts';
import { getPublicConfig, legalDocument } from '#lib/api/public-config.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';

export class ConsumerDeclaration {
	readonly #auth = getAuth();
	readonly #config = getPublicConfig();
	readonly #accept = createMutation(() =>
		acceptImmediatePerformanceMutationOptions()
	);
	requested = $state(false);
	readonly profile = createQuery(() => billingProfileQueryOptions());
	readonly acceptances = createQuery(() => legalAcceptancesQueryOptions());
	readonly loaded = $derived(
		this.profile.data !== undefined && this.acceptances.data !== undefined
	);
	readonly failed = $derived(
		[this.profile, this.acceptances].find((query) => query.isLoadingError)
	);
	readonly declared = $derived(
		this.profile.data !== undefined && this.profile.data !== null
	);
	readonly consumerProtected = $derived(
		this.profile.data?.consumerProtection ?? false
	);
	readonly consumptionTax = $derived(this.profile.data?.consumptionTax ?? null);
	readonly immediatePerformanceRequested = $derived(
		this.acceptances.data?.some(
			(state) =>
				state.kind ===
					AcceptableLegalAcceptanceKind.ImmediatePerformanceRequest &&
				state.acceptedAt !== null
		) ?? false
	);
	readonly needsImmediatePerformance = $derived(
		this.consumerProtected && !this.immediatePerformanceRequested
	);
	readonly ready = $derived(!this.needsImmediatePerformance || this.requested);

	get requesting(): boolean {
		return this.#accept.isPending;
	}

	request(onRequested?: () => void): void {
		if (!this.needsImmediatePerformance) {
			onRequested?.();
			return;
		}
		const organizationId = this.#auth.activeOrganizationId;
		if (!(this.requested && organizationId)) return;
		this.#accept.mutate(
			{
				organizationId,
				version: legalDocument(
					this.#config,
					LegalDocumentKind.ConsumerInformation
				).current.version,
			},
			{ onSuccess: () => onRequested?.() }
		);
	}
}
