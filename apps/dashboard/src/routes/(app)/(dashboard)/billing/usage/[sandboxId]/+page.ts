/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { redirect } from '@sveltejs/kit';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { USAGE_RECORD_PARAM } from '#lib/features/billing/lib/billing-usage-period.ts';
import { Path } from '#lib/routing/paths.ts';
import { resolve } from '$app/paths';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	const search = new URLSearchParams({
		[USAGE_RECORD_PARAM]: params.sandboxId,
	});
	redirect(
		HttpStatus.PERMANENT_REDIRECT,
		`${resolve(Path.BILLING_USAGE)}?${search}`
	);
};
