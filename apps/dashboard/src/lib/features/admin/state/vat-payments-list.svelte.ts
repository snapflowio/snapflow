/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ConsumptionTaxRemittance } from '@snapflow/api-client';
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminVatQuarterQueryOptions,
	recordVatPaymentMutationOptions,
	reverseVatPaymentMutationOptions,
} from '#lib/api/admin/vat.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import AdminReasonModal from '#lib/features/admin/components/shared/admin-reason-modal.svelte';
import RecordVatPaymentModal from '#lib/features/admin/components/vat/record-vat-payment-modal.svelte';
import VatReturnModal from '#lib/features/admin/components/vat/vat-return-modal.svelte';
import {
	selectedVatQuarter,
	VAT_PAYMENT_DEFAULT_SORT,
	VAT_PAYMENT_SORT_ACCESSORS,
	VAT_PAYMENT_SORT_OPTIONS,
	vatPaymentReversible,
	vatPaymentsSearchSchema,
	vatQuarterOptions,
	vatRecordBlockedReason,
} from '#lib/features/admin/lib/lists/vat-payments-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Undo from '~icons/keyline-icons/undo-two-tone';

const REFERENCE_COPY_LABEL = 'Payment reference';
const REVERSE_DESCRIPTION =
	'The payment stays in the list and a reversing row takes it back. Its amount returns to the VAT owed and leaves the spendable margin. The payment reference can then be recorded again with the right amount or quarter.';

export class VatPaymentsList {
	readonly #params = new SearchParams(vatPaymentsSearchSchema);

	readonly quarterOptions = vatQuarterOptions(new Date());
	readonly quarter = $derived(
		selectedVatQuarter(this.#params.current.quarter, this.quarterOptions)
	);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: VAT_PAYMENT_SORT_OPTIONS,
		filterKeys: [],
	});
	readonly quarterQuery = createQuery(() =>
		adminVatQuarterQueryOptions(this.quarter.value)
	);
	readonly #record = createMutation(() => recordVatPaymentMutationOptions());
	readonly #reverse = createMutation(() => reverseVatPaymentMutationOptions());

	readonly #allPayments: readonly ConsumptionTaxRemittance[] = $derived.by(
		() => this.quarterQuery.data?.items ?? []
	);
	readonly #paymentsById = $derived.by(
		() => new Map(this.#allPayments.map((payment) => [payment.id, payment]))
	);
	readonly payments: readonly ConsumptionTaxRemittance[] = $derived.by(() =>
		sortRows(
			this.#allPayments.filter((payment) =>
				matchesSearch(this.controls.search.value, [
					payment.paymentReference,
					payment.note ?? '',
				])
			),
			this.controls.sort ?? VAT_PAYMENT_DEFAULT_SORT,
			VAT_PAYMENT_SORT_ACCESSORS
		)
	);

	readonly #recordBlocked = $derived(
		vatRecordBlockedReason(this.quarterQuery.data)
	);
	readonly create: ResourceCreateAction = $derived({
		label: 'Record payment',
		onSelect: () => this.#openRecord(),
		disabled:
			this.quarterQuery.data === undefined || this.#recordBlocked !== undefined,
		disabledReason: this.#recordBlocked,
	});

	chooseQuarter = (quarter: string): void => {
		void this.#params.update({ quarter });
	};

	openReturn = (): void => {
		const { quarter } = this;
		void modals.open(VatReturnModal, {
			quarter: quarter.value,
			quarterLabel: quarter.label,
		});
	};

	reverse = (payment: ConsumptionTaxRemittance): void => {
		const { quarter } = this;
		void modals.open(AdminReasonModal, {
			title: `Reverse payment ${payment.paymentReference}`,
			description: REVERSE_DESCRIPTION,
			label: 'Why the payment is wrong',
			confirmLabel: 'Reverse payment',
			destructive: true,
			maxLength: ADMIN_NOTE_MAX_LENGTH,
			onSubmit: (note: string) =>
				this.#reverse.mutateAsync({
					quarter: quarter.value,
					remittanceId: payment.id,
					body: { note },
				}),
		});
	};

	paymentActions = (payment: ConsumptionTaxRemittance): ResourceRowAction[] => [
		{
			icon: Undo,
			label: 'Reverse payment',
			onSelect: () => this.reverse(payment),
			visible: vatPaymentReversible(payment),
			destructive: true,
		},
		{
			icon: Copy,
			label: 'Copy payment reference',
			onSelect: () =>
				void copyWithToast(payment.paymentReference, REFERENCE_COPY_LABEL),
		},
	];

	paymentRowActions = (paymentId: string): ResourceRowAction[] => {
		const payment = this.#paymentsById.get(paymentId);
		return payment ? this.paymentActions(payment) : [];
	};

	#openRecord(): void {
		const summary = this.quarterQuery.data;
		if (!summary) return;
		const { quarter } = this;
		void modals.open(RecordVatPaymentModal, {
			quarterLabel: quarter.label,
			dueMicroUsd: summary.dueMicroUsd,
			onRecord: (body) =>
				this.#record.mutateAsync({ quarter: quarter.value, body }),
		});
	}
}
