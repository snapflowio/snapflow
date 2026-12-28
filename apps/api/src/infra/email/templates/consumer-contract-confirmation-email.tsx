/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { IMMEDIATE_PERFORMANCE_REQUEST_TEXT } from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import { Link, Text } from 'react-email';
import type { EmailBrand } from '../types/email.types';
import { EmailButton, EmailFallbackLink } from './_components/email-action';
import {
	EMAIL_CLASS,
	EmailLayout,
	emailStyles,
} from './_components/email-layout';
import { EMAIL_PREVIEW_BRAND } from './_components/email-preview.constants';

export interface ContractDocumentReference {
	title: string;
	version: string;
	sha256: string;
	sourceUrl: string;
}

export interface ConsumerContractConfirmationEmailProps {
	brand: EmailBrand;
	organizationName: string;
	requestedAt: string;
	requestText: string;
	documents: readonly ContractDocumentReference[];
	cancellationUrl: string;
}

const FOOTER_NOTE =
	'You received this email because you asked Snapflow to start providing its service at once. Keep it: it is your copy of the contract.';

export function ConsumerContractConfirmationEmail({
	brand,
	organizationName,
	requestedAt,
	requestText,
	documents,
	cancellationUrl,
}: ConsumerContractConfirmationEmailProps) {
	return (
		<EmailLayout
			brand={brand}
			preview={`Your contract with Snapflow for ${organizationName} is confirmed.`}
			heading="Your contract is confirmed"
			qualifier={`For ${organizationName}, requested ${requestedAt}.`}
			footerNote={FOOTER_NOTE}
		>
			<Text className={EMAIL_CLASS.body} style={emailStyles.paragraph}>
				You asked Snapflow to start providing the service immediately, with this
				statement:
			</Text>
			<Text className={EMAIL_CLASS.body} style={emailStyles.paragraph}>
				&ldquo;{requestText}&rdquo;
			</Text>
			<Text className={EMAIL_CLASS.body} style={emailStyles.paragraph}>
				Your contract consists of these documents. Both are attached to this
				email, and each link opens the exact text in the public repository.
			</Text>
			{documents.map((document) => (
				<Text
					key={document.title}
					className={EMAIL_CLASS.muted}
					style={emailStyles.note}
				>
					<Link href={document.sourceUrl}>{document.title}</Link>, version{' '}
					{document.version}, SHA-256 {document.sha256}
				</Text>
			))}
			<Text className={EMAIL_CLASS.body} style={emailStyles.paragraph}>
				The consumer information explains your right of withdrawal and holds the
				model withdrawal form. You can withdraw from or cancel the contract at
				any time on the cancellation page.
			</Text>
			<EmailButton href={cancellationUrl} label="Withdraw or cancel" />
			<EmailFallbackLink href={cancellationUrl} />
		</EmailLayout>
	);
}

ConsumerContractConfirmationEmail.PreviewProps = {
	brand: EMAIL_PREVIEW_BRAND,
	organizationName: 'Personal',
	requestedAt: 'December 21, 2026 at 10:00 AM UTC',
	requestText: IMMEDIATE_PERFORMANCE_REQUEST_TEXT,
	documents: [
		{
			title: 'Terms of Service',
			version: '2026-12-21',
			sha256:
				'9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
			sourceUrl: 'https://github.com/snapflowio/snapflow',
		},
	],
	cancellationUrl: 'http://localhost:4321/cancel',
} satisfies ConsumerContractConfirmationEmailProps;

export default ConsumerContractConfirmationEmail;
