/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const PATH_SEPARATOR = '/';

export function encodedGitPath(path: string): string {
	return path
		.split(PATH_SEPARATOR)
		.map(encodeURIComponent)
		.join(PATH_SEPARATOR);
}
