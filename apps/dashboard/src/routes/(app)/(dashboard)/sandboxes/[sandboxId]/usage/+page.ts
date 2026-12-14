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
import { sandboxChargesHref } from '#lib/features/sandboxes/lib/sandbox-cost.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	redirect(HttpStatus.PERMANENT_REDIRECT, sandboxChargesHref(params.sandboxId));
};
