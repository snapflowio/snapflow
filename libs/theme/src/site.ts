/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export const PAGE_CONTAINER = 'mx-auto w-full max-w-page px-gutter';
export const META = 'text-meta text-(--text-muted)';
export const MUTED_LINK =
	'rounded-sm transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary)';
export const TAP_TARGET = 'min-h-11 min-w-11';

const BUTTON_BASE =
	'relative inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium tracking-[0.01em] no-underline transition-colors duration-(--motion-quick) ease-out disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 max-md:pointer-coarse:min-h-11';

export const BUTTON_VARIANTS = {
	primary:
		'bg-accent-fill text-(--text-on-accent) hover-hover:bg-(--accent-fill-hover)',
	inverse: 'bg-(--text-inverse) text-(--text-primary) hover-hover:bg-surface-3',
	'inverse-outline':
		'border border-(--text-inverse)/40 bg-transparent text-(--text-inverse) hover-hover:bg-(--text-inverse)/8',
	paper:
		'bg-(--text-primary) text-(--text-inverse) inset-ring inset-ring-black/5 hover-hover:bg-white',
} as const;

export const BUTTON_SIZES = {
	sm: 'h-9 px-4 text-base',
	default: 'h-10 px-5 text-sm',
	lg: 'h-12 px-6 text-base',
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANTS;
export type ButtonSize = keyof typeof BUTTON_SIZES;

export function buttonClass(
	variant: ButtonVariant = 'primary',
	size: ButtonSize = 'default',
	className = ''
) {
	return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`;
}

export const FOOTER_LINK = `${MUTED_LINK} flex min-h-11 w-fit cursor-pointer items-center text-left text-(--text-secondary) md:min-h-0`;
export const FOOTER_HEADING = 'mb-4 text-meta text-(--text-muted)';
