/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ReactNode } from 'react';
import {
	Body,
	Column,
	Container,
	Head,
	Heading,
	Html,
	Img,
	Link,
	Preview,
	Row,
	Section,
	Text,
} from 'react-email';
import {
	EMAIL_COLORS,
	EMAIL_DITHER_SIZE_PIXELS,
	EMAIL_FONT_STACK,
	EMAIL_FONTS,
	EMAIL_HEADING_FONT_STACK,
	EMAIL_MARK_SIZE_PIXELS,
	EMAIL_MONO_FONT_STACK,
	EMAIL_PRODUCT_NAME,
	EMAIL_WEBSITE_PATHS,
} from '../../constants/email.constants';
import type { EmailBrand } from '../../types/email.types';

export const EMAIL_CLASS = {
	gmailBody: 'body',
	gmailScreen: 'sf-gmail-screen',
	gmailDifference: 'sf-gmail-difference',
	page: 'sf-page',
	card: 'sf-card',
	cardInner: 'sf-card-inner',
	surface: 'sf-surface',
	title: 'sf-title',
	heading: 'sf-heading',
	qualifier: 'sf-qualifier',
	body: 'sf-body',
	muted: 'sf-muted',
	subtle: 'sf-subtle',
	link: 'sf-link',
	rule: 'sf-rule',
	code: 'sf-code',
} as const;

const TEXT_RULES: readonly (readonly [string, string])[] = [
	[EMAIL_CLASS.heading, `color: ${EMAIL_COLORS.heading}`],
	[EMAIL_CLASS.qualifier, `color: ${EMAIL_COLORS.qualifier}`],
	[EMAIL_CLASS.body, `color: ${EMAIL_COLORS.body}`],
	[EMAIL_CLASS.muted, `color: ${EMAIL_COLORS.muted}`],
	[EMAIL_CLASS.subtle, `color: ${EMAIL_COLORS.subtle}`],
	[EMAIL_CLASS.link, `color: ${EMAIL_COLORS.link}`],
];

const BACKGROUND_RULES: readonly (readonly [string, string])[] = [
	[EMAIL_CLASS.page, `background-color: ${EMAIL_COLORS.page}`],
	[
		EMAIL_CLASS.card,
		`background-color: ${EMAIL_COLORS.card}; border-color: ${EMAIL_COLORS.border}`,
	],
	[EMAIL_CLASS.cardInner, `background-color: ${EMAIL_COLORS.card}`],
	[
		EMAIL_CLASS.surface,
		`background-color: ${EMAIL_COLORS.codeSurface}; border-color: ${EMAIL_COLORS.border}`,
	],
	[EMAIL_CLASS.rule, `border-color: ${EMAIL_COLORS.border}`],
];

const MOBILE_RULES: readonly (readonly [string, string])[] = [
	[EMAIL_CLASS.cardInner, 'padding: 20px 20px 28px'],
	[EMAIL_CLASS.title, 'font-size: 24px; line-height: 30px'],
	[EMAIL_CLASS.code, 'font-size: 28px; line-height: 36px'],
];

function importantDeclarations(declarations: string): string {
	return declarations
		.split('; ')
		.map((declaration) => `${declaration} !important;`)
		.join(' ');
}

function cssRules(
	rules: readonly (readonly [string, string])[],
	selector: (className: string) => string
): string[] {
	return rules.map(
		([className, declarations]) =>
			`${selector(className)} { ${importantDeclarations(declarations)} }`
	);
}

function headCss(websiteUrl: string): string {
	const classSelector = (className: string) => `.${className}`;
	return [
		':root { color-scheme: dark; supported-color-schemes: dark; }',
		'@media screen {',
		...EMAIL_FONTS.map(
			(font) =>
				`@font-face { font-family: '${font.family}'; font-style: normal; font-weight: ${font.weight}; font-display: swap; src: url(${websiteUrl}${font.path}) format('woff2'); }`
		),
		'}',
		`u + .${EMAIL_CLASS.gmailBody} .${EMAIL_CLASS.gmailScreen} { background: #000000; mix-blend-mode: screen; }`,
		`u + .${EMAIL_CLASS.gmailBody} .${EMAIL_CLASS.gmailDifference} { background: #000000; mix-blend-mode: difference; }`,
		'@media only screen and (max-width: 600px) {',
		...cssRules(MOBILE_RULES, classSelector),
		'}',
		'@media (prefers-color-scheme: dark) {',
		...cssRules([...BACKGROUND_RULES, ...TEXT_RULES], classSelector),
		'}',
		...cssRules(TEXT_RULES, (className) => `[data-ogsc] .${className}`),
		...cssRules(BACKGROUND_RULES, (className) => `[data-ogsb] .${className}`),
	].join('\n');
}

export function darkFill(color: string) {
	return {
		backgroundColor: color,
		backgroundImage: `linear-gradient(${color}, ${color})`,
	};
}

export function GmailGuard({ children }: { children: ReactNode }) {
	return (
		<div className={EMAIL_CLASS.gmailScreen}>
			<div className={EMAIL_CLASS.gmailDifference}>{children}</div>
		</div>
	);
}

export const emailStyles = {
	body: {
		margin: 0,
		padding: 0,
		...darkFill(EMAIL_COLORS.page),
		color: EMAIL_COLORS.body,
		fontFamily: EMAIL_FONT_STACK,
	},
	page: {
		width: '100%',
		padding: '40px 12px 48px',
		...darkFill(EMAIL_COLORS.page),
	},
	container: {
		width: '100%',
		maxWidth: '560px',
		margin: '0 auto',
		...darkFill(EMAIL_COLORS.page),
	},
	header: {
		padding: '0 4px 20px',
		...darkFill(EMAIL_COLORS.page),
	},
	mark: {
		display: 'block',
		border: 0,
	},
	markCell: {
		width: `${EMAIL_MARK_SIZE_PIXELS + 10}px`,
		verticalAlign: 'middle',
		...darkFill(EMAIL_COLORS.page),
	},
	wordmarkCell: {
		verticalAlign: 'middle',
		...darkFill(EMAIL_COLORS.page),
	},
	wordmark: {
		margin: 0,
		color: EMAIL_COLORS.heading,
		fontFamily: EMAIL_HEADING_FONT_STACK,
		fontSize: '20px',
		fontWeight: 600,
		lineHeight: `${EMAIL_MARK_SIZE_PIXELS}px`,
		letterSpacing: '-0.01em',
		textDecoration: 'none',
	},
	card: {
		...darkFill(EMAIL_COLORS.card),
		border: `1px solid ${EMAIL_COLORS.border}`,
		borderRadius: '16px',
	},
	dither: {
		display: 'block',
		width: '100%',
		maxWidth: `${EMAIL_DITHER_SIZE_PIXELS.width}px`,
		height: 'auto',
		border: 0,
		borderRadius: '15px 15px 0 0',
	},
	cardInner: {
		padding: '20px 32px 32px',
		borderRadius: '0 0 15px 15px',
		...darkFill(EMAIL_COLORS.card),
	},
	title: {
		margin: '0 0 20px',
		color: EMAIL_COLORS.heading,
		fontFamily: EMAIL_HEADING_FONT_STACK,
		fontSize: '28px',
		fontWeight: 600,
		lineHeight: '34px',
		letterSpacing: '-0.02em',
		wordBreak: 'break-word',
	},
	qualifier: {
		color: EMAIL_COLORS.qualifier,
	},
	paragraph: {
		margin: '0 0 16px',
		color: EMAIL_COLORS.body,
		fontFamily: EMAIL_FONT_STACK,
		fontSize: '15px',
		lineHeight: '24px',
		wordBreak: 'break-word',
	},
	note: {
		margin: '20px 0 0',
		color: EMAIL_COLORS.muted,
		fontFamily: EMAIL_FONT_STACK,
		fontSize: '13px',
		lineHeight: '20px',
		wordBreak: 'break-word',
	},
	link: {
		color: EMAIL_COLORS.link,
		textDecoration: 'underline',
	},
	surface: {
		margin: '4px 0 0',
		padding: '22px 16px',
		...darkFill(EMAIL_COLORS.codeSurface),
		border: `1px solid ${EMAIL_COLORS.border}`,
		borderRadius: '12px',
		textAlign: 'center' as const,
	},
	footer: {
		padding: '24px 4px 0',
		...darkFill(EMAIL_COLORS.page),
	},
	footerText: {
		margin: '0 0 8px',
		color: EMAIL_COLORS.muted,
		fontFamily: EMAIL_FONT_STACK,
		fontSize: '12px',
		lineHeight: '18px',
	},
	footerLink: {
		color: EMAIL_COLORS.muted,
		textDecoration: 'underline',
	},
	legal: {
		margin: '16px 0 0',
		color: EMAIL_COLORS.subtle,
		fontFamily: EMAIL_MONO_FONT_STACK,
		fontSize: '11px',
		lineHeight: '16px',
	},
} as const;

const FOOTER_SEPARATOR = ' · ';

type EmailLayoutProps = {
	brand: EmailBrand;
	preview: string;
	heading: string;
	qualifier?: string;
	footerNote: string;
	copyrightYear?: string;
	children: ReactNode;
};

export function EmailLayout({
	brand,
	preview,
	heading,
	qualifier,
	footerNote,
	copyrightYear = String(new Date().getUTCFullYear()),
	children,
}: EmailLayoutProps) {
	const websiteUrl = (path: string) => `${brand.websiteUrl}${path}`;
	const footerLinks = [
		{ label: EMAIL_PRODUCT_NAME, href: brand.websiteUrl },
		{ label: 'Docs', href: websiteUrl(EMAIL_WEBSITE_PATHS.docs) },
		{ label: 'Terms', href: websiteUrl(EMAIL_WEBSITE_PATHS.terms) },
		{ label: 'Privacy', href: websiteUrl(EMAIL_WEBSITE_PATHS.privacy) },
	];
	return (
		<Html lang="en" dir="ltr" style={darkFill(EMAIL_COLORS.page)}>
			<Head>
				<title>{heading}</title>
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<meta name="color-scheme" content="dark" />
				<meta name="supported-color-schemes" content="dark" />
				<style>{headCss(brand.websiteUrl)}</style>
			</Head>
			<Preview>{preview}</Preview>
			<Body
				className={`${EMAIL_CLASS.gmailBody} ${EMAIL_CLASS.page}`}
				style={emailStyles.body}
			>
				<Section
					className={EMAIL_CLASS.page}
					bgcolor={EMAIL_COLORS.page}
					style={emailStyles.page}
				>
					<Container
						className={EMAIL_CLASS.page}
						bgcolor={EMAIL_COLORS.page}
						style={emailStyles.container}
					>
						<Section
							className={EMAIL_CLASS.page}
							bgcolor={EMAIL_COLORS.page}
							style={emailStyles.header}
						>
							<Row bgcolor={EMAIL_COLORS.page}>
								<Column style={emailStyles.markCell}>
									<Img
										src={websiteUrl(EMAIL_WEBSITE_PATHS.mark)}
										width={EMAIL_MARK_SIZE_PIXELS}
										height={EMAIL_MARK_SIZE_PIXELS}
										alt=""
										style={emailStyles.mark}
										data-skip-in-text
									/>
								</Column>
								<Column style={emailStyles.wordmarkCell}>
									<GmailGuard>
										<Link
											href={brand.websiteUrl}
											className={EMAIL_CLASS.heading}
											style={emailStyles.wordmark}
										>
											{EMAIL_PRODUCT_NAME}
										</Link>
									</GmailGuard>
								</Column>
							</Row>
						</Section>
						<Section
							className={EMAIL_CLASS.card}
							bgcolor={EMAIL_COLORS.card}
							style={emailStyles.card}
						>
							<Img
								src={websiteUrl(EMAIL_WEBSITE_PATHS.dither)}
								width={EMAIL_DITHER_SIZE_PIXELS.width}
								height={EMAIL_DITHER_SIZE_PIXELS.height}
								alt=""
								style={emailStyles.dither}
								data-skip-in-text
							/>
							<Section
								tdClassName={EMAIL_CLASS.cardInner}
								bgcolor={EMAIL_COLORS.card}
								style={emailStyles.cardInner}
							>
								<GmailGuard>
									<Heading
										as="h1"
										className={`${EMAIL_CLASS.title} ${EMAIL_CLASS.heading}`}
										style={emailStyles.title}
									>
										{heading}
										{qualifier && (
											<>
												<br />
												<span
													className={EMAIL_CLASS.qualifier}
													style={emailStyles.qualifier}
												>
													{qualifier}
												</span>
											</>
										)}
									</Heading>
									{children}
								</GmailGuard>
							</Section>
						</Section>
						<Section
							className={EMAIL_CLASS.page}
							bgcolor={EMAIL_COLORS.page}
							style={emailStyles.footer}
						>
							<GmailGuard>
								<Text
									className={EMAIL_CLASS.muted}
									style={emailStyles.footerText}
								>
									{footerNote}
								</Text>
								<Text
									className={EMAIL_CLASS.muted}
									style={emailStyles.footerText}
								>
									{footerLinks.map((link, index) => (
										<span key={link.label}>
											{index > 0 && FOOTER_SEPARATOR}
											<Link
												href={link.href}
												className={EMAIL_CLASS.muted}
												style={emailStyles.footerLink}
											>
												{link.label}
											</Link>
										</span>
									))}
								</Text>
								<Text className={EMAIL_CLASS.subtle} style={emailStyles.legal}>
									© {copyrightYear} {EMAIL_PRODUCT_NAME}. All rights reserved.
								</Text>
							</GmailGuard>
						</Section>
					</Container>
				</Section>
			</Body>
		</Html>
	);
}
