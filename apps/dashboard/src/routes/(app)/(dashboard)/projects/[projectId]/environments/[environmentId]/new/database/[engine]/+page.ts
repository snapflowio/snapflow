/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { error } from '@sveltejs/kit';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { parseDatabaseEngine } from '#lib/features/services/lib/database-engine.ts';
import type { PageLoad } from './$types';

const ENGINE_NOT_FOUND = 'Database engine not found';

export const load: PageLoad = ({ params }) => {
	const engine = parseDatabaseEngine(params.engine);
	if (!engine) error(HttpStatus.NOT_FOUND, ENGINE_NOT_FOUND);
	return { engine };
};
