/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LegalContact, LegalEntity } from '@snapflow/legal';

interface LegalContactBlockProps {
	title: string;
	contact: LegalContact;
	phone?: LegalEntity['phone'];
}

export function EmailLink({ email }: { email: string }) {
	return <a href={`mailto:${email}`}>{email}</a>;
}

export function LegalContactBlock({
	title,
	contact,
	phone,
}: LegalContactBlockProps) {
	if (!(contact.name || contact.address || contact.email)) return null;
	return (
		<>
			<h2>{title}</h2>
			<p>
				{contact.name && (
					<>
						{contact.name}
						<br />
					</>
				)}
				{contact.address && (
					<>
						{contact.address}
						<br />
					</>
				)}
				{phone && (
					<>
						Phone: {phone}
						<br />
					</>
				)}
				{contact.email && <EmailLink email={contact.email} />}
			</p>
		</>
	);
}
