/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AnchorHTMLAttributes } from 'react';

const BUTTON_BASE =
	'relative inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-[550] tracking-[0.01em] no-underline transition-colors duration-(--motion-quick) ease-out disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 max-md:pointer-coarse:min-h-11';

export const BUTTON_VARIANTS = {
	primary:
		'bg-accent-fill text-(--text-on-accent) hover-hover:bg-(--accent-fill-hover)',
	secondary:
		'border border-white/5 bg-surface-5 text-(--text-primary) hover-hover:bg-surface-6',
	outline:
		'border border-border bg-transparent text-(--text-primary) hover-hover:bg-surface-5',
	inverse: 'bg-bg text-(--text-primary) hover-hover:bg-surface-3',
	'inverse-outline':
		'border border-(--text-inverse)/25 bg-transparent text-(--text-inverse) hover-hover:bg-(--text-inverse)/10',
} as const;

export const BUTTON_SIZES = {
	default: 'h-10 px-5 text-sm',
	lg: 'h-12 px-6 text-base',
	xl: 'h-14 px-8 text-lg',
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

type ButtonProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
	variant?: ButtonVariant;
	size?: ButtonSize;
};

export function Button({
	variant,
	size,
	className,
	children,
	...props
}: ButtonProps) {
	return (
		<a className={buttonClass(variant, size, className)} {...props}>
			{children}
		</a>
	);
}
