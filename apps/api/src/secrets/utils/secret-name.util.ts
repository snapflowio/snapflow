/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const SECRET_NAME_NORMALIZATION_FORM = 'NFKC';
const SECRET_NAME_LOCALE = 'en-US';

export function normalizeSecretName(name: string): string {
	return name
		.trim()
		.normalize(SECRET_NAME_NORMALIZATION_FORM)
		.toLocaleLowerCase(SECRET_NAME_LOCALE);
}
