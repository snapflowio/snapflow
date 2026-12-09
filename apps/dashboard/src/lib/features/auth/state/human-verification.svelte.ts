/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PublicConfig } from '@snapflow/api-client';
import { TURNSTILE_UNAVAILABLE_MESSAGE } from '@snapflow/schemas/auth/constants/turnstile.constants';
import type { Attachment } from 'svelte/attachments';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { loadTurnstile } from '#lib/features/auth/lib/turnstile-script.ts';

const VERIFICATION_FAILED_MESSAGE =
	"We couldn't confirm you're human. Refresh the page and try again.";
const VERIFICATION_CANCELLED_MESSAGE =
	'The verification check was interrupted. Try again.';

export class HumanVerification {
	readonly #config: PublicConfig['humanVerification'];
	#widgetId: string | null = null;
	#token: string | null = null;
	readonly #waiters: PromiseWithResolvers<string>[] = [];
	#failure: SnapflowError | null = null;
	interactive = $state(false);

	constructor(config: PublicConfig['humanVerification']) {
		this.#config = config;
	}

	readonly widget: Attachment<HTMLElement> = (element) => {
		let detached = false;
		loadTurnstile().then(
			() => {
				if (detached) return;
				this.#widgetId =
					turnstile.render(element, {
						sitekey: this.#config.siteKey,
						action: this.#config.action,
						appearance: 'interaction-only',
						size: 'flexible',
						callback: (token) => this.#accept(token),
						'expired-callback': () => {
							this.#token = null;
						},
						'before-interactive-callback': () => {
							this.interactive = true;
						},
						'after-interactive-callback': () => {
							this.interactive = false;
						},
						'error-callback': () => {
							this.#fail(new SnapflowError(VERIFICATION_FAILED_MESSAGE));
						},
						'unsupported-callback': () => {
							this.#fail(new SnapflowError(TURNSTILE_UNAVAILABLE_MESSAGE));
						},
					}) ?? null;
			},
			() => this.#fail(new SnapflowError(TURNSTILE_UNAVAILABLE_MESSAGE))
		);
		return () => {
			detached = true;
			if (this.#widgetId) turnstile.remove(this.#widgetId);
			this.#widgetId = null;
			this.#token = null;
			this.interactive = false;
			this.#rejectWaiters(new SnapflowError(VERIFICATION_CANCELLED_MESSAGE));
		};
	};

	token(): Promise<string> {
		if (this.#token) {
			const token = this.#token;
			this.#token = null;
			if (this.#widgetId) turnstile.reset(this.#widgetId);
			return Promise.resolve(token);
		}
		if (this.#failure) {
			const failure = this.#failure;
			this.#failure = null;
			return Promise.reject(failure);
		}
		const waiter = Promise.withResolvers<string>();
		this.#waiters.push(waiter);
		return waiter.promise;
	}

	#accept(token: string): void {
		this.#failure = null;
		const waiter = this.#waiters.shift();
		if (!waiter) {
			this.#token = token;
			return;
		}
		if (this.#widgetId) turnstile.reset(this.#widgetId);
		waiter.resolve(token);
	}

	#fail(failure: SnapflowError): void {
		if (this.#waiters.length > 0) {
			this.#rejectWaiters(failure);
			return;
		}
		this.#failure = failure;
	}

	#rejectWaiters(failure: SnapflowError): void {
		for (const waiter of this.#waiters.splice(0)) waiter.reject(failure);
	}
}
