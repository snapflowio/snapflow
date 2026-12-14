/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { toast as sonner } from 'svelte-sonner';
import ToastContent from './toast-content.svelte';
import { AUTO_DISMISS_MS, type ToastInput } from './toast-model.ts';
import { IMPORTANT_VARIANTS } from './toast-variants.ts';

type ToastOptions = Omit<ToastInput, 'message' | 'variant'>;

const PERSISTENT_DURATION = 0;
const DEFAULT_VARIANT = 'default';

function sonnerDuration(input: ToastInput): number {
	const duration =
		input.duration ?? (input.action ? PERSISTENT_DURATION : AUTO_DISMISS_MS);
	return duration <= PERSISTENT_DURATION ? Number.POSITIVE_INFINITY : duration;
}

function contentKey(input: ToastInput): string {
	return JSON.stringify([
		input.variant ?? DEFAULT_VARIANT,
		input.message,
		input.description ?? null,
	]);
}

class ToastState {
	readonly #routeScoped = new Set<string>();
	readonly #byContent = new Map<string, string>();

	add = (input: ToastInput): string => {
		const same = this.#byContent.get(contentKey(input));
		return this.#show(
			same !== undefined && this.#isActive(same) ? same : crypto.randomUUID(),
			input
		);
	};

	update = (id: string, input: ToastInput): boolean => {
		if (!this.#isActive(id)) return false;
		this.#show(id, input);
		return true;
	};

	dismiss = (id: string): void => {
		this.#routeScoped.delete(id);
		sonner.dismiss(id);
	};

	dismissAll = (): void => {
		this.#routeScoped.clear();
		sonner.dismiss();
	};

	leaveRoute = (): void => {
		for (const id of this.#routeScoped) sonner.dismiss(id);
		this.#routeScoped.clear();
	};

	#isActive(id: string): boolean {
		return sonner.getActiveToasts().some((active) => active.id === id);
	}

	#show(id: string, input: ToastInput): string {
		const key = contentKey(input);
		this.#byContent.set(key, id);
		const release = () => {
			this.#routeScoped.delete(id);
			if (this.#byContent.get(key) === id) this.#byContent.delete(key);
		};
		sonner.custom(ToastContent, {
			id,
			duration: sonnerDuration(input),
			important: IMPORTANT_VARIANTS.has(input.variant ?? 'default'),
			componentProps: { toast: input, closeToast: () => this.dismiss(id) },
			onDismiss: release,
			onAutoClose: release,
		});
		if (input.persistAcrossRoutes) this.#routeScoped.delete(id);
		else this.#routeScoped.add(id);
		return id;
	}
}

export const toasts = new ToastState();

export const toast = Object.assign((input: ToastInput) => toasts.add(input), {
	success: (message: string, options?: ToastOptions) =>
		toasts.add({ ...options, message, variant: 'success' }),
	error: (message: string, options?: ToastOptions) =>
		toasts.add({ ...options, message, variant: 'error' }),
	warning: (message: string, options?: ToastOptions) =>
		toasts.add({ ...options, message, variant: 'warning' }),
	info: (message: string, options?: ToastOptions) =>
		toasts.add({ ...options, message, variant: 'info' }),
	update: (id: string, input: ToastInput) => toasts.update(id, input),
	dismiss: (id: string) => toasts.dismiss(id),
	dismissAll: () => toasts.dismissAll(),
});
