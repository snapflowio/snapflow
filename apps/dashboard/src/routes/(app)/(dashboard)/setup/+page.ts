/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { redirect } from '@sveltejs/kit';
import { noop } from '@tanstack/svelte-query';
import {
	authenticatedUserQueryOptions,
	legalAcceptancesQueryOptions,
} from '#lib/api/account/terms.ts';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { requireSession } from '#lib/features/auth/lib/auth-redirects.ts';
import {
	isOnboardingGoal,
	onboardingPending,
	SETUP_GOAL_PARAM,
} from '#lib/features/onboarding/lib/onboarding.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ parent, untrack, url }) => {
	const { queryClient, session } = await parent();
	untrack(() => requireSession(session, url));
	const [user] = await Promise.all([
		queryClient.query(authenticatedUserQueryOptions()),
		queryClient.query(legalAcceptancesQueryOptions()).catch(noop),
	]);
	if (!onboardingPending(user.onboarding)) {
		redirect(HttpStatus.TEMPORARY_REDIRECT, resolvePath(Path.HOME));
	}
	const goal = untrack(() => url.searchParams.get(SETUP_GOAL_PARAM));
	return {
		onboarding: user.onboarding,
		goal: isOnboardingGoal(goal) ? goal : null,
	};
};
