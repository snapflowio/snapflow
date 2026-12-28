/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const ALPHANUMERIC_ALPHABET =
	'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const RANDOM_RANGE = 4_294_967_296;

export function randomIndex(count: number): number {
	const unbiasedLimit = RANDOM_RANGE - (RANDOM_RANGE % count);
	for (;;) {
		const [random = unbiasedLimit] = crypto.getRandomValues(new Uint32Array(1));
		if (random < unbiasedLimit) return random % count;
	}
}

export function randomText(alphabet: string, length: number): string {
	return Array.from({ length }, () =>
		alphabet.charAt(randomIndex(alphabet.length))
	).join('');
}

export function randomAlphanumeric(length: number): string {
	return randomText(ALPHANUMERIC_ALPHABET, length);
}
