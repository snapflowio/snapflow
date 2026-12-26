/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const REPEAT_MARKER = '\u00a0';

class Announcer {
	#message = $state('');

	get message(): string {
		return this.#message;
	}

	announce(message: string): void {
		this.#message =
			this.#message === message ? `${message}${REPEAT_MARKER}` : message;
	}
}

export const announcer = new Announcer();
