/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BlockedPropertyBatch } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	discardBlockedPropertyBatchMutationOptions,
	recordBlockedPropertyBatchMutationOptions,
	sanctionsBlockedPropertyBatchesQueryOptions,
} from '#lib/api/admin/sanctions-cases.ts';
import {
	type ConfirmCopy,
	ConfirmTone,
	confirm,
} from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import RecordBatchModal from '#lib/features/admin/components/sanctions/record-batch-modal.svelte';
import { downloadJson } from '#lib/features/admin/lib/json-download.ts';
import { blockedPropertyBatchFileName } from '#lib/features/admin/lib/lists/sanctions-cases-list.ts';

const DISCARD_COPY = {
	title: 'Discard batch',
	text: [
		'Discard only a batch that was never executed in the Safe. ',
		{
			text: 'If the Safe already executed it, record the transaction instead.',
			error: true,
		},
	],
	confirmLabel: 'Discard batch',
} as const satisfies ConfirmCopy;

export class SanctionsCaseBatches {
	readonly query;
	readonly #record = createMutation(() =>
		recordBlockedPropertyBatchMutationOptions()
	);
	readonly #discard = createMutation(() =>
		discardBlockedPropertyBatchMutationOptions()
	);

	constructor(caseId: () => string, enabled: () => boolean) {
		this.query = createQuery(() => ({
			...sanctionsBlockedPropertyBatchesQueryOptions(caseId()),
			enabled: enabled(),
		}));
	}

	download = (batch: BlockedPropertyBatch): void => {
		downloadJson(batch.safeBatch, blockedPropertyBatchFileName(batch));
	};

	record = (batch: BlockedPropertyBatch): void => {
		void modals.open(RecordBatchModal, {
			onSubmit: (transactionHash: string) =>
				this.#record.mutateAsync({
					caseId: batch.caseId,
					batchId: batch.id,
					transactionHash,
				}),
		});
	};

	discard = (batch: BlockedPropertyBatch): void => {
		void confirm({
			...DISCARD_COPY,
			tone: ConfirmTone.Danger,
			action: () =>
				this.#discard.mutateAsync({ caseId: batch.caseId, batchId: batch.id }),
		});
	};
}
