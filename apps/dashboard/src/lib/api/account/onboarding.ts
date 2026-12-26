/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	completeOnboarding,
	type OnboardingProgress,
	recordOnboardingProgress,
} from '@snapflow/api-client';
import { getAuthenticatedUserQueryKey } from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';

export function recordOnboardingProgressMutationOptions() {
	return mutationOptions({
		mutationFn: async (progress: OnboardingProgress) =>
			(await recordOnboardingProgress({ body: progress })).data,
		onSuccess: (user, _progress, _result, context) => {
			context.client.setQueryData(getAuthenticatedUserQueryKey(), user);
		},
		meta: { failure: 'Failed to save your setup progress' },
	});
}

export function completeOnboardingMutationOptions() {
	return mutationOptions({
		mutationFn: async () => (await completeOnboarding()).data,
		onSuccess: (user, _variables, _result, context) => {
			context.client.setQueryData(getAuthenticatedUserQueryKey(), user);
		},
		meta: { failure: 'Failed to finish setup' },
	});
}
