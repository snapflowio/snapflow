/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Section, Text } from 'react-email';
import {
	EMAIL_COLORS,
	EMAIL_MONO_FONT_STACK,
	ONE_TIME_CODE_COPY,
	type OneTimeCodePurpose,
} from '../../constants/email.constants';
import type { EmailBrand } from '../../types/email.types';
import { EMAIL_CLASS, EmailLayout, emailStyles } from './email-layout';

export interface OneTimeCodeEmailProps {
	brand: EmailBrand;
	code: string;
	expiresInMinutes: number;
}

const CODE_LETTER_SPACING = '0.28em';

const codeStyle = {
	margin: 0,
	paddingLeft: CODE_LETTER_SPACING,
	color: EMAIL_COLORS.heading,
	fontFamily: EMAIL_MONO_FONT_STACK,
	fontSize: '32px',
	fontWeight: 500,
	lineHeight: '40px',
	letterSpacing: CODE_LETTER_SPACING,
	fontVariantNumeric: 'tabular-nums',
} as const;

export function OneTimeCodeEmail({
	brand,
	code,
	purpose,
	expiresInMinutes,
}: OneTimeCodeEmailProps & { purpose: OneTimeCodePurpose }) {
	const copy = ONE_TIME_CODE_COPY[purpose];
	return (
		<EmailLayout
			brand={brand}
			preview={copy.preview}
			heading={copy.heading}
			qualifier={copy.qualifier}
			footerNote={copy.ignoreNote}
		>
			<Section
				className={EMAIL_CLASS.surface}
				bgcolor={EMAIL_COLORS.codeSurface}
				style={emailStyles.surface}
			>
				<Text
					className={`${EMAIL_CLASS.code} ${EMAIL_CLASS.heading}`}
					style={codeStyle}
				>
					{code}
				</Text>
			</Section>
			<Text className={EMAIL_CLASS.muted} style={emailStyles.note}>
				The code works once and expires in {expiresInMinutes} minutes. Never
				share it; Snapflow will never ask you for it.
			</Text>
		</EmailLayout>
	);
}
