/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MDXInstance } from 'astro';
import { indexPartials, requirePartial } from './partial-id';

type PartialModule = MDXInstance<Record<string, unknown>>;

const PARTIAL_MODULES = indexPartials(
	import.meta.glob<PartialModule>('/src/partials/*.mdx', { eager: true })
);

export function partialComponent(id: string): PartialModule['Content'] {
	return requirePartial(PARTIAL_MODULES, id).Content;
}
