/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HostVerificationKind } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	hostVerificationQueryOptions,
	requestHostVerificationMutationOptions,
} from '#lib/api/host-profile.ts';
import { canRequestHostVerification } from '#lib/features/listings/lib/host-verification.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

export class HostVerificationRequest {
	readonly #permission = getOrganizationPermission();
	readonly query = createQuery(() => hostVerificationQueryOptions());
	readonly #request = createMutation(() =>
		requestHostVerificationMutationOptions()
	);

	kind = $state<HostVerificationKind>(HostVerificationKind.Business);

	readonly canWrite = $derived(this.#permission.can({ listings: ['write'] }));
	readonly requesting = $derived(this.#request.isPending);
	readonly canRequest = $derived(
		this.query.data !== undefined && canRequestHostVerification(this.query.data)
	);

	select = (kind: HostVerificationKind): void => {
		this.kind = kind;
	};

	request = (): void => {
		this.#request.mutate({ kind: this.kind });
	};
}
