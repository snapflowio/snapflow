/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const GZIP_MAGIC = Buffer.from('1f8b', 'hex');

export function isGzip(content: Uint8Array): boolean {
	return GZIP_MAGIC.equals(content.subarray(0, GZIP_MAGIC.length));
}
