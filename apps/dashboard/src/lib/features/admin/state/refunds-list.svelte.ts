/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CustomerRefund } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminAllRefundsQueryOptions,
	cancelRefundMutationOptions,
	createRefundMutationOptions,
} from '#lib/api/admin/refunds.ts';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import CancelRefundModal from '#lib/features/admin/components/refunds/cancel-refund-modal.svelte';
import CreateRefundModal from '#lib/features/admin/components/refunds/create-refund-modal.svelte';
import { downloadJson } from '#lib/features/admin/lib/json-download.ts';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	copyId,
	matchesFilter,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	REFUND_FILTER_KEYS,
	REFUND_REASON_LABEL,
	REFUND_SAFE_BATCH_FILE_PREFIX,
	REFUND_SORT_ACCESSORS,
	REFUND_SORT_OPTIONS,
	REFUND_STATUS_OPTIONS,
	refundCancellable,
	refundsSearchSchema,
} from '#lib/features/admin/lib/lists/refunds-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Ban from '~icons/keyline-icons/ban-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FileArrowDown from '~icons/keyline-icons/file-arrow-down-two-tone';

export class RefundsList {
	readonly #params = new SearchParams(refundsSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: REFUND_SORT_OPTIONS,
		filterKeys: REFUND_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'status',
				label: 'Status',
				options: REFUND_STATUS_OPTIONS,
				values: this.#params.current.status,
				onChange: (status) => void this.#params.update({ status }),
			}),
		],
	});
	readonly refundsQuery = createQuery(() => adminAllRefundsQueryOptions());
	readonly #refundCreation = new IdempotentSubmission();
	readonly #create = createMutation(() =>
		createRefundMutationOptions(this.#refundCreation)
	);
	readonly #cancel = createMutation(() => cancelRefundMutationOptions());

	readonly #allRefunds: readonly CustomerRefund[] = $derived.by(
		() => this.refundsQuery.data ?? []
	);
	readonly #refundsById = $derived.by(
		() => new Map(this.#allRefunds.map((refund) => [refund.id, refund]))
	);
	readonly refunds: readonly CustomerRefund[] = $derived.by(() =>
		sortRows(
			this.#allRefunds.filter(
				(refund) =>
					matchesSearch(this.controls.search.value, [
						refund.id,
						refund.organizationId,
						REFUND_REASON_LABEL[refund.reason],
						refund.note,
						...refund.chargeIds,
					]) && matchesFilter(this.#params.current.status, refund.status)
			),
			this.controls.sort ?? null,
			REFUND_SORT_ACCESSORS
		)
	);

	readonly panel = new OpenRowParam(
		() => this.refunds,
		(refund) => refund.id
	);

	readonly create: ResourceCreateAction = {
		label: 'Create refund',
		onSelect: () => this.#openCreate(),
	};

	refundActions = (refund: CustomerRefund): ResourceRowAction[] => [
		{
			icon: FileArrowDown,
			label: 'Download Safe batch',
			onSelect: () => this.downloadBatch(refund),
			visible: refund.safeTransaction !== null,
		},
		{
			icon: Ban,
			label: 'Cancel refund',
			onSelect: () => this.cancel(refund),
			visible: refundCancellable(refund),
		},
		{
			icon: Copy,
			label: 'Copy organization ID',
			onSelect: () => copyId(refund.organizationId),
		},
	];

	refundRowActions = (refundId: string): ResourceRowAction[] => {
		const refund = this.#refundsById.get(refundId);
		return refund ? this.refundActions(refund) : [];
	};

	downloadBatch = (refund: CustomerRefund): void => {
		if (refund.safeTransaction === null) return;
		downloadJson(
			refund.safeTransaction,
			`${REFUND_SAFE_BATCH_FILE_PREFIX}-${refund.id}`
		);
	};

	cancel = (refund: CustomerRefund): void => {
		void modals.open(CancelRefundModal, {
			refund,
			onCancel: (body) =>
				this.#cancel.mutateAsync({ refundId: refund.id, body }),
		});
	};

	#openCreate(): void {
		void modals.open(CreateRefundModal, {
			onCreate: async (body) => {
				const created = await this.#create.mutateAsync(body);
				this.panel.open(created.id);
			},
		});
	}
}
