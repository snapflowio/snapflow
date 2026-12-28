/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SvelteSet } from 'svelte/reactivity';
import { submitMutation } from '#lib/components/form/submit.ts';

export class PendingDownloads {
	readonly #pending = new SvelteSet<string>();

	has(key: string): boolean {
		return this.#pending.has(key);
	}

	run = async (key: string, download: () => Promise<void>): Promise<void> => {
		if (this.#pending.has(key)) return;
		this.#pending.add(key);
		try {
			await submitMutation(download);
		} finally {
			this.#pending.delete(key);
		}
	};
}
