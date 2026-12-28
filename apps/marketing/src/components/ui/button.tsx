/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ButtonSize,
	type ButtonVariant,
	buttonClass,
} from '@snapflow/theme/site';
import type { AnchorHTMLAttributes } from 'react';
import { appLinkRel } from '@/constants/paths';

export { buttonClass };

type ButtonProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
	variant?: ButtonVariant;
	size?: ButtonSize;
};

export function Button({
	variant,
	size,
	className,
	children,
	rel,
	...props
}: ButtonProps) {
	return (
		<a
			className={buttonClass(variant, size, className)}
			rel={rel ?? appLinkRel(props.href)}
			{...props}
		>
			{children}
		</a>
	);
}
