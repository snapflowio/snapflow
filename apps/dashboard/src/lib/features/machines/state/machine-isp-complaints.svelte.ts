/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { IspComplaint } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { silentSuccessMutation } from '#lib/api/client/mutation-meta.ts';
import {
	forwardIspComplaintMutationOptions,
	ispComplaintsQueryOptions,
	ispStatementMutationOptions,
} from '#lib/api/machines/isp-complaints.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ForwardIspComplaintModal from '#lib/features/machines/components/detail/forward-isp-complaint-modal.svelte';
import type { MachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';
import { downloadFile } from '#lib/utils/download-file.ts';

export class MachineIspComplaints {
	readonly #detail: MachineDetail;
	readonly query;
	readonly forward;
	readonly statement;

	readonly complaints: readonly IspComplaint[] = $derived.by(
		() => this.query.data ?? []
	);
	readonly canForward = $derived.by(() => this.#detail.canWrite);

	constructor(detail: MachineDetail) {
		this.#detail = detail;
		this.query = createQuery(() =>
			ispComplaintsQueryOptions(this.#detail.machine.id)
		);
		this.forward = createMutation(() =>
			silentSuccessMutation(
				forwardIspComplaintMutationOptions(this.#detail.machine.id)
			)
		);
		this.statement = createMutation(() =>
			ispStatementMutationOptions(this.#detail.machine.id)
		);
	}

	open = (): void => {
		void modals.open(ForwardIspComplaintModal, { complaints: this });
	};

	download = (complaint: IspComplaint): void => {
		this.statement.mutate(complaint, {
			onSuccess: ({ data, filename }) => downloadFile(data, filename),
		});
	};
}
