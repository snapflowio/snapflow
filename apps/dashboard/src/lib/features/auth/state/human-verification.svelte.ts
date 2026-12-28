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
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import { loadTurnstile } from '#lib/features/auth/lib/turnstile-script.ts';

const FLEXIBLE_WIDGET_MINIMUM_WIDTH = 300;
const VERIFICATION_FAILED_MESSAGE =
	"We couldn't confirm you're human. Refresh the page and try again.";
const VERIFICATION_NEEDED_MESSAGE =
	'Complete the human verification check to continue.';
const VERIFICATION_CANCELLED_MESSAGE =
	'The verification check was interrupted. Try again.';

export class HumanVerification {
	readonly #config: PublicConfig['humanVerification'];
	#element: HTMLElement | null = null;
	#widgetId: string | null = null;
	#token: string | null = null;
	readonly #waiters: PromiseWithResolvers<string>[] = [];
	#failure: SnapflowError | null = null;
	#retry: (() => void) | null = null;
	interactive = $state(false);

	constructor(config: PublicConfig['humanVerification']) {
		this.#config = config;
	}

	readonly widget: Attachment<HTMLElement> = (element) => {
		this.#element = element;
		this.#render(element);
		return () => {
			this.#element = null;
			if (this.#widgetId) turnstile.remove(this.#widgetId);
			this.#widgetId = null;
			this.#token = null;
			this.#retry = null;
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
		const retry = this.#retry;
		if (this.#failure && !retry) return Promise.reject(this.#failure);
		const waiter = Promise.withResolvers<string>();
		this.#waiters.push(waiter);
		if (retry) {
			this.#failure = null;
			this.#retry = null;
			retry();
		}
		return waiter.promise;
	}

	#render(element: HTMLElement): void {
		loadTurnstile().then(
			() => {
				if (this.#element !== element || this.#widgetId) return;
				this.#widgetId =
					turnstile.render(element, {
						sitekey: this.#config.siteKey,
						action: this.#config.action,
						appearance: 'interaction-only',
						size:
							element.clientWidth < FLEXIBLE_WIDGET_MINIMUM_WIDTH
								? 'compact'
								: 'flexible',
						callback: (token) => this.#accept(token),
						'expired-callback': () => {
							this.#token = null;
						},
						'before-interactive-callback': () => {
							this.interactive = true;
							announcer.announce(VERIFICATION_NEEDED_MESSAGE);
						},
						'after-interactive-callback': () => {
							this.interactive = false;
						},
						'error-callback': () => {
							this.#fail(new SnapflowError(VERIFICATION_FAILED_MESSAGE), () => {
								if (this.#widgetId) turnstile.reset(this.#widgetId);
							});
						},
						'unsupported-callback': () => {
							this.#fail(
								new SnapflowError(TURNSTILE_UNAVAILABLE_MESSAGE),
								null
							);
						},
					}) ?? null;
			},
			() => {
				if (this.#element !== element) return;
				this.#fail(new SnapflowError(TURNSTILE_UNAVAILABLE_MESSAGE), () => {
					this.#render(element);
				});
			}
		);
	}

	#accept(token: string): void {
		this.#failure = null;
		this.#retry = null;
		const waiter = this.#waiters.shift();
		if (!waiter) {
			this.#token = token;
			return;
		}
		if (this.#widgetId) turnstile.reset(this.#widgetId);
		waiter.resolve(token);
	}

	#fail(failure: SnapflowError, retry: (() => void) | null): void {
		this.#failure = failure;
		this.#retry = retry;
		this.#rejectWaiters(failure);
	}

	#rejectWaiters(failure: SnapflowError): void {
		for (const waiter of this.#waiters.splice(0)) waiter.reject(failure);
	}
}
