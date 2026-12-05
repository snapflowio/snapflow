/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Button, Link, Section, Text } from 'react-email';
import {
	EMAIL_COLORS,
	EMAIL_FONT_STACK,
} from '../../constants/email.constants';
import { darkFill, EMAIL_CLASS, emailStyles } from './email-layout';

const buttonStyle = {
	display: 'inline-block',
	padding: '12px 24px',
	...darkFill(EMAIL_COLORS.primary),
	color: EMAIL_COLORS.onPrimary,
	borderRadius: '999px',
	fontFamily: EMAIL_FONT_STACK,
	fontSize: '15px',
	fontWeight: 600,
	lineHeight: '20px',
	letterSpacing: '0.01em',
	textDecoration: 'none',
} as const;

const buttonRowStyle = {
	margin: '8px 0 4px',
} as const;

const fallbackLinkStyle = {
	...emailStyles.link,
	wordBreak: 'break-all' as const,
};

export function EmailButton({ href, label }: { href: string; label: string }) {
	return (
		<Section style={buttonRowStyle}>
			<Button href={href} style={buttonStyle}>
				{label}
			</Button>
		</Section>
	);
}

export function EmailFallbackLink({ href }: { href: string }) {
	return (
		<Text
			className={EMAIL_CLASS.muted}
			style={emailStyles.note}
			data-skip-in-text
		>
			If the button does not work, paste this link into your browser:{' '}
			<Link href={href} className={EMAIL_CLASS.link} style={fallbackLinkStyle}>
				{href}
			</Link>
		</Text>
	);
}
