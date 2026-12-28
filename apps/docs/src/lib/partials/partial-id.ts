/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const PARTIALS_ROOT = '/src/partials/';
export const PARTIAL_EXTENSION = '.mdx';

export function partialId(path: string): string {
	return path.slice(
		path.lastIndexOf(PARTIALS_ROOT) + PARTIALS_ROOT.length,
		-PARTIAL_EXTENSION.length
	);
}

export function indexPartials<T>(
	modules: Record<string, T>
): ReadonlyMap<string, T> {
	return new Map(
		Object.entries(modules).map(([path, module]) => [partialId(path), module])
	);
}

export function requirePartial<T>(
	partials: ReadonlyMap<string, T>,
	id: string
): T {
	const partial = partials.get(id);
	if (partial === undefined) {
		throw new Error(
			`Partial "${id}" has no file at apps/docs${PARTIALS_ROOT}${id}${PARTIAL_EXTENSION}`
		);
	}
	return partial;
}
