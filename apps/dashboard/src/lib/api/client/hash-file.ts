/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const HASH_ALGORITHM = 'SHA-256';

export async function hashFile(file: File): Promise<string> {
	const digest = await crypto.subtle.digest(
		HASH_ALGORITHM,
		await file.arrayBuffer()
	);
	return new Uint8Array(digest).toHex();
}
