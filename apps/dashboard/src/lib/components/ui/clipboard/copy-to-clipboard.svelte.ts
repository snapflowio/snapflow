/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { onDestroy } from 'svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';

const COPIED_RESET_MS = 2000;
const COPIED_LABEL = 'Copied';
const COPY_FAILED_LABEL = 'Copy failed';

type ClipboardContent = string | (() => Promise<string>);

async function writeTextToClipboard(content: ClipboardContent): Promise<void> {
	if (typeof content === 'string')
		return navigator.clipboard.writeText(content);
	if (
		typeof ClipboardItem !== 'undefined' &&
		typeof navigator.clipboard.write === 'function'
	) {
		const blob = content().then(
			(value) => new Blob([value], { type: 'text/plain' })
		);
		return navigator.clipboard.write([
			new ClipboardItem({ 'text/plain': blob }),
		]);
	}
	return navigator.clipboard.writeText(await content());
}

export class CopyToClipboard {
	#copied = $state(false);
	#copyFailed = $state(false);
	#timer: ReturnType<typeof setTimeout> | null = null;

	constructor() {
		onDestroy(() => this.#clearTimer());
	}

	get copied(): boolean {
		return this.#copied;
	}

	get copyFailed(): boolean {
		return this.#copyFailed;
	}

	label(idle: string): string {
		if (this.#copied) return COPIED_LABEL;
		if (this.#copyFailed) return COPY_FAILED_LABEL;
		return idle;
	}

	copy = async (content: ClipboardContent): Promise<boolean> => {
		this.#copyFailed = false;
		try {
			await writeTextToClipboard(content);
			this.#copied = true;
			announcer.announce(COPIED_LABEL);
			this.#clearTimer();
			this.#timer = setTimeout(() => {
				this.#timer = null;
				this.#copied = false;
			}, COPIED_RESET_MS);
			return true;
		} catch {
			this.#copied = false;
			this.#copyFailed = true;
			announcer.announce(COPY_FAILED_LABEL);
			return false;
		}
	};

	reset = (): void => {
		this.#clearTimer();
		this.#copied = false;
		this.#copyFailed = false;
	};

	#clearTimer(): void {
		if (this.#timer === null) return;
		clearTimeout(this.#timer);
		this.#timer = null;
	}
}
