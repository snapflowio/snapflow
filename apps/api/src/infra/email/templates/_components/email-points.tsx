/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Column, Row, Section, Text } from 'react-email';
import {
	EMAIL_COLORS,
	EMAIL_FONT_STACK,
	EMAIL_MONO_FONT_STACK,
} from '../../constants/email.constants';
import { EMAIL_CLASS } from './email-layout';

export interface EmailPoint {
	label: string;
	value: string;
}

const FULL_WIDTH_PERCENT = 100;

const rowStyle = {
	margin: '4px 0 20px',
} as const;

const pointStyle = {
	paddingLeft: '14px',
	borderLeft: `1px solid ${EMAIL_COLORS.border}`,
	verticalAlign: 'top',
} as const;

const labelStyle = {
	margin: '0 0 4px',
	color: EMAIL_COLORS.muted,
	fontFamily: EMAIL_FONT_STACK,
	fontSize: '13px',
	lineHeight: '18px',
} as const;

const valueStyle = {
	margin: 0,
	color: EMAIL_COLORS.heading,
	fontFamily: EMAIL_MONO_FONT_STACK,
	fontSize: '18px',
	lineHeight: '26px',
	fontVariantNumeric: 'tabular-nums',
} as const;

export function EmailPoints({ points }: { points: readonly EmailPoint[] }) {
	const width = `${Math.floor(FULL_WIDTH_PERCENT / points.length)}%`;
	return (
		<Section style={rowStyle}>
			<Row>
				{points.map((point) => (
					<Column
						key={point.label}
						className={EMAIL_CLASS.rule}
						style={{ ...pointStyle, width }}
					>
						<Text className={EMAIL_CLASS.muted} style={labelStyle}>
							{point.label}
						</Text>
						<Text className={EMAIL_CLASS.heading} style={valueStyle}>
							{point.value}
						</Text>
					</Column>
				))}
			</Row>
		</Section>
	);
}
