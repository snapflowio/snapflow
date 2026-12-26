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
import { effectivePermissionsQueryOptions } from '#lib/api/organizations/permissions.ts';
import { requireSession } from '#lib/features/auth/lib/auth-redirects.ts';
import {
	onboardingPending,
	runsSetup,
	setupHref,
} from '#lib/features/onboarding/lib/onboarding.ts';
import { followOrganizationLink } from '#lib/features/organizations/lib/organization-link.ts';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ parent, untrack, url }) => {
	const { queryClient, session } = await parent();
	untrack(() => requireSession(session, url));
	const [user] = await Promise.all([
		queryClient.query({
			...authenticatedUserQueryOptions(),
			staleTime: 'static',
		}),
		followOrganizationLink(queryClient, url),
		queryClient.query(legalAcceptancesQueryOptions()).catch(noop),
	]);
	const organizationId = session?.session.activeOrganizationId;
	if (
		!organizationId ||
		session.session.impersonatedBy ||
		!onboardingPending(user.onboarding)
	) {
		return;
	}
	const { roles } = await queryClient.query(
		effectivePermissionsQueryOptions(organizationId)
	);
	if (runsSetup(roles)) redirect(HttpStatus.TEMPORARY_REDIRECT, setupHref());
};
