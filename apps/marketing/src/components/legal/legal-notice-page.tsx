/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LEGAL_DOCUMENT_HISTORY_URL,
	LegalDocumentKind,
	type LegalEntity,
} from '@snapflow/legal';
import { SITE_CONFIG } from '@/config/site';
import { Path } from '@/constants/paths';
import { EmailLink, LegalContactBlock } from './legal-contact-block';
import { LegalContentLayout } from './legal-content-layout';

const CONTACT_LANGUAGES = 'English';

const LEGAL_DOCUMENT_AUDIENCE = {
	[LegalDocumentKind.TERMS]: 'Everyone who uses Snapflow.',
	[LegalDocumentKind.HOST_TERMS]:
		'Hosts who offer machines on the marketplace, in addition to the Terms of Service.',
	[LegalDocumentKind.PRIVACY]:
		'How we handle the personal data of everyone who uses Snapflow or this site.',
	[LegalDocumentKind.CONSUMER_INFORMATION]:
		'Consumers in the EU, EEA, UK and Switzerland: the right of withdrawal and the model withdrawal form.',
	[LegalDocumentKind.DPA]:
		'Customers whose workloads hold personal data: how Snapflow processes it for them. Part of the Terms of Service.',
	[LegalDocumentKind.SUBPROCESSORS]:
		'The companies that process personal data for Snapflow, and how we announce changes.',
} as const satisfies Record<LegalDocumentKind, string>;

export interface LegalNoticeDocument {
	readonly kind: LegalDocumentKind;
	readonly title: string;
	readonly path: string;
}

interface LegalNoticePageProps {
	entity: LegalEntity;
	removalOrderEmail: string | null;
	documents: readonly LegalNoticeDocument[];
}

interface ContactPointsProps {
	entity: LegalEntity;
	removalOrderEmail: string | null;
}

function ContactPoints({ entity, removalOrderEmail }: ContactPointsProps) {
	return (
		<>
			<h2>Contact points</h2>
			<ul>
				{entity.email && (
					<li>
						Authorities, including under the EU Digital Services Act:{' '}
						<EmailLink email={entity.email} />
					</li>
				)}
				<li>
					Users and the public: <EmailLink email={SITE_CONFIG.ABUSE_EMAIL} />{' '}
					for abuse and illegal content,{' '}
					<EmailLink email={SITE_CONFIG.SUPPORT_EMAIL} /> for everything else
				</li>
				{removalOrderEmail && (
					<li>
						Removal orders under the EU Terrorist Content Online Regulation:{' '}
						<EmailLink email={removalOrderEmail} />. It reaches the person on
						call at any hour.
					</li>
				)}
				<li>Languages: {CONTACT_LANGUAGES}</li>
			</ul>
		</>
	);
}

function CompanyBlock({ entity }: { entity: LegalEntity }) {
	const lines = [
		entity.name,
		entity.form && entity.state
			? `${entity.form}, organized in ${entity.state}`
			: entity.form,
		entity.registration && `Registration: ${entity.registration}`,
		entity.address,
		entity.phone && `Phone: ${entity.phone}`,
		entity.vatId && `VAT ID: ${entity.vatId}`,
		entity.ukVatId && `UK VAT ID: ${entity.ukVatId}`,
	].filter((line) => Boolean(line));
	if (lines.length === 0 && !entity.email) return null;
	return (
		<>
			<h2>Company</h2>
			<p>
				{lines.map((line) => (
					<span key={line} className="block">
						{line}
					</span>
				))}
				{entity.email && <EmailLink email={entity.email} />}
			</p>
		</>
	);
}

export function LegalNoticePage({
	entity,
	removalOrderEmail,
	documents,
}: LegalNoticePageProps) {
	return (
		<LegalContentLayout title="Legal notice">
			<CompanyBlock entity={entity} />
			<ContactPoints entity={entity} removalOrderEmail={removalOrderEmail} />
			<LegalContactBlock
				title="EU representative"
				contact={entity.euRepresentative}
			/>
			<LegalContactBlock
				title="UK representative"
				contact={entity.ukRepresentative}
			/>
			<LegalContactBlock
				title="Designated copyright agent"
				contact={entity.dmcaAgent}
				phone={entity.phone}
			/>
			<h2>Legal documents</h2>
			<ul>
				{documents.map((document) => (
					<li key={document.kind}>
						<a href={document.path}>{document.title}</a>:{' '}
						{LEGAL_DOCUMENT_AUDIENCE[document.kind]}
					</li>
				))}
				<li>
					<a href={Path.SANCTIONS}>Sanctioned countries and regions</a>: Where
					Snapflow is not available.
				</li>
			</ul>
			<p>
				Earlier versions of every document are in their{' '}
				<a href={LEGAL_DOCUMENT_HISTORY_URL}>version history</a>.
			</p>
		</LegalContentLayout>
	);
}
