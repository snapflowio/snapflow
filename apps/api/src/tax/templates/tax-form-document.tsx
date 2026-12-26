/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Document,
	Page,
	renderToBuffer,
	StyleSheet,
	Text,
	View,
} from '@react-pdf/renderer';
import { InternationalText } from '../../common/pdf/international-text';
import {
	PDF_BOLD_WEIGHT,
	PDF_FONT_FAMILY,
	PDF_MONO_FONT_FAMILY,
} from '../../common/pdf/pdf-fonts';
import { SnapflowLogo } from '../../common/pdf/snapflow-logo';
import type {
	TaxDocumentContent,
	TaxDocumentSection,
} from '../types/tax-document.types';

const PAGE_SIZE = 'LETTER';
const LANGUAGE = 'en';
const LOGO_SIZE = 32;
const PAGE_LABEL = 'Page';
const PAGE_SEPARATOR = 'of';

const COLOR = {
	TEXT: '#111111',
	MUTED: '#6b6b6b',
	RULE: '#d9d9d9',
} as const;

const styles = StyleSheet.create({
	page: {
		fontFamily: PDF_FONT_FAMILY,
		fontSize: 9,
		color: COLOR.TEXT,
		paddingTop: 40,
		paddingBottom: 56,
		paddingHorizontal: 44,
		lineHeight: 1.45,
	},
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
		marginBottom: 20,
	},
	title: { fontSize: 13, fontWeight: PDF_BOLD_WEIGHT },
	subtitle: { color: COLOR.MUTED, marginTop: 2 },
	section: { marginBottom: 14 },
	heading: {
		fontWeight: PDF_BOLD_WEIGHT,
		marginBottom: 4,
		paddingBottom: 2,
		borderBottomWidth: 0.75,
		borderBottomColor: COLOR.TEXT,
	},
	row: {
		flexDirection: 'row',
		paddingVertical: 3,
		borderBottomWidth: 0.5,
		borderBottomColor: COLOR.RULE,
	},
	label: { width: 190, color: COLOR.MUTED, paddingRight: 8 },
	value: { flex: 1 },
	mono: { fontFamily: PDF_MONO_FONT_FAMILY },
	paragraph: { marginBottom: 4 },
	footer: {
		position: 'absolute',
		bottom: 24,
		left: 44,
		right: 44,
		flexDirection: 'row',
		justifyContent: 'space-between',
		color: COLOR.MUTED,
		fontSize: 8,
	},
});

function Section({ section }: { section: TaxDocumentSection }) {
	return (
		<View style={styles.section} wrap={false}>
			<Text style={styles.heading}>{section.heading}</Text>
			{section.rows.map((row) => (
				<View key={row.label} style={styles.row}>
					<Text style={styles.label}>{row.label}</Text>
					{row.monospace ? (
						<Text style={[styles.value, styles.mono]}>{row.value}</Text>
					) : (
						<InternationalText text={row.value} style={styles.value} />
					)}
				</View>
			))}
			{section.paragraphs.map((paragraph) => (
				<Text key={paragraph} style={styles.paragraph}>
					{paragraph}
				</Text>
			))}
		</View>
	);
}

function TaxDocumentPage({ content }: { content: TaxDocumentContent }) {
	return (
		<Page size={PAGE_SIZE} style={styles.page}>
			<View style={styles.header}>
				<SnapflowLogo size={LOGO_SIZE} />
				<View>
					<Text style={styles.title}>{content.title}</Text>
					<Text style={styles.subtitle}>{content.subtitle}</Text>
				</View>
			</View>
			{content.sections.map((section) => (
				<Section key={section.heading} section={section} />
			))}
			<View style={styles.footer} fixed>
				<Text>{content.footer}</Text>
				<Text
					render={({ subPageNumber, subPageTotalPages }) =>
						`${PAGE_LABEL} ${subPageNumber} ${PAGE_SEPARATOR} ${subPageTotalPages}`
					}
				/>
			</View>
		</Page>
	);
}

function TaxDocuments({
	contents,
}: {
	contents: readonly [TaxDocumentContent, ...TaxDocumentContent[]];
}) {
	const [first] = contents;
	return (
		<Document
			title={first.title}
			author={first.issuer}
			creator={first.issuer}
			producer={first.issuer}
			language={LANGUAGE}
			creationDate={first.createdAt}
			modificationDate={first.createdAt}
		>
			{contents.map((content) => (
				<TaxDocumentPage key={content.key} content={content} />
			))}
		</Document>
	);
}

export function renderTaxDocumentsPdf(
	contents: readonly [TaxDocumentContent, ...TaxDocumentContent[]]
): Promise<Buffer> {
	return renderToBuffer(<TaxDocuments contents={contents} />);
}

export function renderTaxDocumentPdf(
	content: TaxDocumentContent
): Promise<Buffer> {
	return renderTaxDocumentsPdf([content]);
}
