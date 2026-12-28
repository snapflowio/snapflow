/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Fragment } from 'react';
import { Section, Text } from 'react-email';
import {
	ALERT_ACTION,
	ALERT_CONTEXT_LABELS,
	ALERT_EMAIL_FOOTER,
} from '../constants/alert-email.constants';
import {
	EMAIL_COLORS,
	EMAIL_FONT_STACK,
	EMAIL_HEADING_FONT_STACK,
	EMAIL_MONO_FONT_STACK,
} from '../constants/email.constants';
import type { EmailBrand } from '../types/email.types';
import {
	EMAIL_CLASS,
	EmailLayout,
	emailStyles,
} from './_components/email-layout';
import { EmailPoints } from './_components/email-points';
import { EMAIL_PREVIEW_BRAND } from './_components/email-preview.constants';

export interface AlertEmailProps {
	brand: EmailBrand;
}

const groupLabelStyle = {
	margin: '12px 0 0',
	fontFamily: EMAIL_MONO_FONT_STACK,
	fontSize: '12px',
	lineHeight: '16px',
	letterSpacing: '0.08em',
	textTransform: 'uppercase',
} as const;

const alertStyle = {
	marginTop: '12px',
	paddingTop: '20px',
	borderTop: `1px solid ${EMAIL_COLORS.border}`,
} as const;

const summaryStyle = {
	margin: '0 0 8px',
	color: EMAIL_COLORS.heading,
	fontFamily: EMAIL_HEADING_FONT_STACK,
	fontSize: '18px',
	fontWeight: 600,
	lineHeight: '24px',
} as const;

const contextStyle = {
	margin: '0 0 6px',
	color: EMAIL_COLORS.muted,
	fontFamily: EMAIL_FONT_STACK,
	fontSize: '13px',
	lineHeight: '20px',
} as const;

const contextValueStyle = {
	color: EMAIL_COLORS.body,
	fontFamily: EMAIL_MONO_FONT_STACK,
	wordBreak: 'break-all',
} as const;

function AlertDetails({ resolved }: { resolved: boolean }) {
	const started = { label: 'Started', value: ALERT_ACTION.startedAt };
	return (
		<Section className={EMAIL_CLASS.rule} style={alertStyle}>
			{ALERT_ACTION.ifSeveral}
			<Text className={EMAIL_CLASS.heading} style={summaryStyle}>
				{ALERT_ACTION.summary}
			</Text>
			{ALERT_ACTION.end}
			{ALERT_ACTION.withDescription}
			<Text className={EMAIL_CLASS.body} style={emailStyles.paragraph}>
				{ALERT_ACTION.value}
			</Text>
			{ALERT_ACTION.end}
			<EmailPoints
				points={
					resolved
						? [started, { label: 'Resolved', value: ALERT_ACTION.endedAt }]
						: [{ label: 'Severity', value: ALERT_ACTION.severity }, started]
				}
			/>
			{ALERT_CONTEXT_LABELS.map(({ name, label }) => (
				<Fragment key={name}>
					{ALERT_ACTION.withLabel(name)}
					<Text className={EMAIL_CLASS.muted} style={contextStyle}>
						{label}{' '}
						<span className={EMAIL_CLASS.body} style={contextValueStyle}>
							{ALERT_ACTION.value}
						</span>
					</Text>
					{ALERT_ACTION.end}
				</Fragment>
			))}
		</Section>
	);
}

function AlertGroup({
	label,
	count,
	range,
	resolved,
}: {
	label: string;
	count: string;
	range: string;
	resolved: boolean;
}) {
	const tone = resolved ? EMAIL_CLASS.muted : EMAIL_CLASS.link;
	return (
		<>
			<Text
				className={tone}
				style={{
					...groupLabelStyle,
					color: resolved ? EMAIL_COLORS.muted : EMAIL_COLORS.link,
				}}
			>
				{label} · {count}
			</Text>
			{range}
			<AlertDetails resolved={resolved} />
			{ALERT_ACTION.end}
		</>
	);
}

export function AlertEmail({ brand }: AlertEmailProps) {
	return (
		<EmailLayout
			brand={brand}
			preview={ALERT_ACTION.qualifier}
			heading={ALERT_ACTION.title}
			qualifier={ALERT_ACTION.qualifier}
			footerNote={ALERT_EMAIL_FOOTER}
			copyrightYear={ALERT_ACTION.copyrightYear}
		>
			{ALERT_ACTION.ifFiring}
			<AlertGroup
				label="Firing"
				count={ALERT_ACTION.firingCount}
				range={ALERT_ACTION.rangeFiring}
				resolved={false}
			/>
			{ALERT_ACTION.end}
			{ALERT_ACTION.ifResolved}
			<AlertGroup
				label="Resolved"
				count={ALERT_ACTION.resolvedCount}
				range={ALERT_ACTION.rangeResolved}
				resolved
			/>
			{ALERT_ACTION.end}
			<Text className={EMAIL_CLASS.muted} style={emailStyles.note}>
				{ALERT_ACTION.note}
			</Text>
		</EmailLayout>
	);
}

AlertEmail.PreviewProps = {
	brand: EMAIL_PREVIEW_BRAND,
} satisfies AlertEmailProps;

export default AlertEmail;
