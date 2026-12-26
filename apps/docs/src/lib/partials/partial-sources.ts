/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { indexPartials, requirePartial } from './partial-id';

const PARTIAL_SOURCES = indexPartials(
	import.meta.glob<string>('/src/partials/*.mdx', {
		query: '?raw',
		import: 'default',
		eager: true,
	})
);

export function partialSource(id: string): string {
	return requirePartial(PARTIAL_SOURCES, id);
}
