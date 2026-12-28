/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type BanHardware,
	banHardware,
	type DecideHostVerification,
	decideAdminHostVerification,
	type ListAdminHostVerificationsData,
	type ListBannedHardwareData,
	liftHardwareBan,
} from '@snapflow/api-client';
import {
	listAdminHostVerificationsInfiniteOptions,
	listAdminHostVerificationsQueryKey,
	listBannedHardwareInfiniteOptions,
	listBannedHardwareQueryKey,
	listVerificationReviewsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';

interface HostVerificationDecision {
	decision: DecideHostVerification;
	organizationId: string;
}

export function hostVerificationsInfiniteQueryOptions(
	query: ListAdminHostVerificationsData['query']
) {
	return listAdminHostVerificationsInfiniteOptions({ query });
}

export function decideHostVerificationMutationOptions() {
	return mutationOptions({
		mutationFn: ({ decision, organizationId }: HostVerificationDecision) =>
			decideAdminHostVerification({
				path: { organizationId },
				body: decision,
			}),
		meta: {
			success: 'Host verification updated',
			failure: 'Failed to update the host verification',
			invalidates: [listAdminHostVerificationsQueryKey()],
		},
	});
}

export function bannedHardwareInfiniteQueryOptions(
	query: ListBannedHardwareData['query']
) {
	return listBannedHardwareInfiniteOptions({ query });
}

export function banHardwareMutationOptions() {
	return mutationOptions({
		mutationFn: (body: BanHardware) => banHardware({ body }),
		meta: {
			success: 'Hardware banned',
			failure: 'Failed to ban the hardware',
			invalidates: [
				listBannedHardwareQueryKey(),
				listVerificationReviewsQueryKey(),
			],
		},
	});
}

export function liftHardwareBanMutationOptions() {
	return mutationOptions({
		mutationFn: (bannedHardwareId: string) =>
			liftHardwareBan({ path: { bannedHardwareId } }),
		meta: {
			success: 'Hardware ban lifted',
			failure: 'Failed to lift the hardware ban',
			invalidates: [listBannedHardwareQueryKey()],
		},
	});
}
