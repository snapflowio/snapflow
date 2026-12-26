/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { downloadFile } from '#lib/utils/download-file.ts';

const JSON_INDENT = 2;
const JSON_EXTENSION = '.json';

export function downloadJson(value: unknown, name: string): void {
	downloadFile(
		JSON.stringify(value, null, JSON_INDENT),
		`${name}${JSON_EXTENSION}`
	);
}
