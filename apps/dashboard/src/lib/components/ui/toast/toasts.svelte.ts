/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { toast as sonner } from 'svelte-sonner';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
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

function isPersistent(input: ToastInput): boolean {
	return sonnerDuration(input) === Number.POSITIVE_INFINITY;
}

interface ActiveToast {
	id: string;
	input: ToastInput;
}

function activeToasts(): ActiveToast[] {
	return sonner.getActiveToasts().map(({ id, componentProps }) => ({
		id: String(id),
		input: componentProps?.toast as ToastInput,
	}));
}

class ToastState {
	add = (input: ToastInput): string => {
		const key = contentKey(input);
		const same = activeToasts().find(
			(active) => contentKey(active.input) === key
		);
		return this.#show(same?.id ?? crypto.randomUUID(), input);
	};

	error = (input: ToastInput): string | null => {
		const surface = modals.failureTarget();
		if (!surface) return this.add(input);
		surface.fail(input);
		return null;
	};

	update = (id: string, input: ToastInput): boolean => {
		if (!activeToasts().some((active) => active.id === id)) return false;
		this.#show(id, input);
		return true;
	};

	dismiss = (id: string): void => {
		sonner.dismiss(id);
	};

	leaveRoute = (): void => {
		for (const { id, input } of activeToasts()) {
			if (isPersistent(input)) sonner.dismiss(id);
		}
	};

	#show(id: string, input: ToastInput): string {
		sonner.custom(ToastContent, {
			id,
			description: contentKey(input),
			duration: sonnerDuration(input),
			important: IMPORTANT_VARIANTS.has(input.variant ?? DEFAULT_VARIANT),
			componentProps: { toast: input },
		});
		return id;
	}
}

export const toasts = new ToastState();

export const toast = Object.assign((input: ToastInput) => toasts.add(input), {
	success: (message: string, options?: ToastOptions) =>
		toasts.add({ ...options, message, variant: 'success' }),
	error: (message: string, options?: ToastOptions) =>
		toasts.error({ ...options, message, variant: 'error' }),
	warning: (message: string, options?: ToastOptions) =>
		toasts.add({ ...options, message, variant: 'warning' }),
	info: (message: string, options?: ToastOptions) =>
		toasts.add({ ...options, message, variant: 'info' }),
	update: (id: string, input: ToastInput) => toasts.update(id, input),
	dismiss: (id: string) => toasts.dismiss(id),
});
