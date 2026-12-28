/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';

const PATH_SEPARATOR = '/';

export function isInNamespaces(
	path: string,
	namespaces: readonly string[]
): boolean {
	const candidate = `${path}${PATH_SEPARATOR}`.toLowerCase();
	return (
		namespaces.length === 0 ||
		namespaces.some((namespace) =>
			candidate.startsWith(`${namespace}${PATH_SEPARATOR}`.toLowerCase())
		)
	);
}

export function repositoryNameParts(fullName: string): {
	owner: string;
	name: string;
} {
	const separator = fullName.lastIndexOf(PATH_SEPARATOR);
	return {
		owner: fullName.slice(0, separator),
		name: fullName.slice(separator + 1),
	};
}

export function assertInNamespaces(
	repository: string,
	namespaces: readonly string[]
): void {
	if (!isInNamespaces(repository, namespaces)) {
		throw GIT_PROVIDER_ERRORS.repositoryNotFound();
	}
}
