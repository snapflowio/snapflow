/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	hostTaxProfileQueryOptions,
	signedTaxFormMutationOptions,
	taxRecipientCopyMutationOptions,
} from '#lib/api/host-tax-profile.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { MANAGE_PAYOUTS_REASON } from '#lib/features/earnings/state/earnings-page.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import TaxFormModal from '#lib/features/tax/components/tax-form-modal.svelte';
import { downloadFile } from '#lib/utils/download-file.ts';

export class TaxProfilePage {
	readonly #permission = getOrganizationPermission();
	readonly canRead = $derived(this.#permission.can({ payouts: ['read'] }));
	readonly canManage = $derived(this.#permission.can({ payouts: ['manage'] }));
	readonly manageReason = $derived(
		this.canManage ? undefined : MANAGE_PAYOUTS_REASON
	);
	readonly query = createQuery(() => ({
		...hostTaxProfileQueryOptions(),
		enabled: this.canRead,
	}));
	readonly #signedForm = createMutation(() => signedTaxFormMutationOptions());
	readonly #recipientCopy = createMutation(() =>
		taxRecipientCopyMutationOptions()
	);

	readonly downloadingForm = $derived(this.#signedForm.isPending);
	readonly downloadingYear = $derived(
		this.#recipientCopy.isPending ? this.#recipientCopy.variables : undefined
	);

	openForm = (): void => {
		const profile = this.query.data;
		if (!profile || !this.canManage) return;
		void modals.open(TaxFormModal, { profile });
	};

	downloadForm = (): void => {
		if (!this.canManage) return;
		this.#signedForm.mutate(undefined, {
			onSuccess: ({ data, filename }) => downloadFile(data, filename),
		});
	};

	downloadRecipientCopy = (year: number): void => {
		if (!this.canManage) return;
		this.#recipientCopy.mutate(year, {
			onSuccess: ({ data, filename }) => downloadFile(data, filename),
		});
	};
}
