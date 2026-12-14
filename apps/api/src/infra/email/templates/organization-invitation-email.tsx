/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Text } from 'react-email';
import { EMAIL_PRODUCT_NAME } from '../constants/email.constants';
import type { EmailBrand } from '../types/email.types';
import { EmailButton, EmailFallbackLink } from './_components/email-action';
import {
	EMAIL_CLASS,
	EmailLayout,
	emailStyles,
} from './_components/email-layout';
import { EMAIL_PREVIEW_BRAND } from './_components/email-preview.constants';

export interface OrganizationInvitationEmailProps {
	brand: EmailBrand;
	organizationName: string;
	invitedBy: string;
	invitationUrl: string;
	expiresAt: string;
}

export function OrganizationInvitationEmail({
	brand,
	organizationName,
	invitedBy,
	invitationUrl,
	expiresAt,
}: OrganizationInvitationEmailProps) {
	return (
		<EmailLayout
			brand={brand}
			preview={`${invitedBy} invited you to join ${organizationName} on ${EMAIL_PRODUCT_NAME}.`}
			heading={`Join ${organizationName}`}
			qualifier={`${invitedBy} invited you.`}
			footerNote={`You received this email because ${invitedBy} invited this address. If you were not expecting it, you can ignore it.`}
		>
			<Text className={EMAIL_CLASS.body} style={emailStyles.paragraph}>
				Accept to work with the {organizationName} organization on{' '}
				{EMAIL_PRODUCT_NAME}. The invitation expires on {expiresAt}.
			</Text>
			<EmailButton href={invitationUrl} label="Accept invitation" />
			<EmailFallbackLink href={invitationUrl} />
		</EmailLayout>
	);
}

OrganizationInvitationEmail.PreviewProps = {
	brand: EMAIL_PREVIEW_BRAND,
	organizationName: 'Acme Robotics',
	invitedBy: 'Ada Lovelace',
	invitationUrl:
		'http://localhost:3000/dashboard/invitations/8f14e45f-ceea-467a-9575-2a4b1f0c3d7e',
	expiresAt: 'December 10, 2026 at 4:00 PM UTC',
} satisfies OrganizationInvitationEmailProps;

export default OrganizationInvitationEmail;
