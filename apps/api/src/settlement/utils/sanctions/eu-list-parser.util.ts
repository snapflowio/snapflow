/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	EU_FORMAT,
	EU_XML,
} from '../../constants/sanctions-list-formats.constants';
import { SanctionedPartyKind } from '../../enums/sanctions/sanctioned-party-kind.enum';
import type {
	SanctionedPartyRecord,
	SanctionsListParser,
} from '../../types/sanctions.types';
import { listedEvmAddressesInText } from './listed-evm-address.util';
import {
	emptyPartyDraft,
	nameFromParts,
	type SanctionedPartyDraft,
	sanctionedPartyRecord,
} from './sanctioned-party-draft.util';
import { timestamp, yearSpan, yearsInText } from './sanctions-list-date.util';
import { walkXmlElements, type XmlElement } from './xml-element-walker.util';

function aliasName(attributes: XmlElement['attributes']): string {
	return (
		attributes[EU_XML.WHOLE_NAME]?.trim() ||
		nameFromParts([
			attributes[EU_XML.FIRST_NAME],
			attributes[EU_XML.MIDDLE_NAME],
			attributes[EU_XML.LAST_NAME],
		])
	);
}

function birthYears(attributes: XmlElement['attributes']): number[] {
	return [
		...yearsInText(attributes[EU_XML.YEAR]),
		...yearSpan(
			attributes[EU_XML.YEAR_RANGE_FROM],
			attributes[EU_XML.YEAR_RANGE_TO]
		),
	];
}

function entityField(
	entry: SanctionedPartyDraft,
	{ name, parent, attributes, text }: XmlElement
): void {
	const country = attributes[EU_XML.COUNTRY_ISO2_CODE] ?? '';
	if (name === EU_XML.NAME_ALIAS) entry.aliases.push(aliasName(attributes));
	if (name === EU_XML.SUBJECT_TYPE) {
		entry.kind =
			EU_FORMAT.KIND.get(attributes[EU_XML.CODE] ?? '') ??
			SanctionedPartyKind.OTHER;
	}
	if (name === EU_XML.BIRTHDATE) {
		entry.dobYears.push(...birthYears(attributes));
		entry.countries.push(country);
	}
	if (name === EU_XML.CITIZENSHIP) {
		entry.nationalities.push(country);
		entry.countries.push(country);
	}
	if (name === EU_XML.ADDRESS) entry.countries.push(country);
	if (name === EU_XML.REGULATION && parent === EU_XML.ENTITY) {
		entry.programs.push(attributes[EU_XML.PROGRAMME] ?? '');
	}
	if (name === EU_XML.REMARK) {
		entry.addresses.push(...listedEvmAddressesInText(text));
	}
}

export const parseEuList: SanctionsListParser = async (chunks) => {
	const parties: SanctionedPartyRecord[] = [];
	let entry = emptyPartyDraft();
	let generationDate: string | undefined;
	await walkXmlElements(chunks, (element) => {
		if (element.name === EU_XML.ENTITY) {
			entry.entryId = element.attributes[EU_XML.LOGICAL_ID] ?? '';
			parties.push(sanctionedPartyRecord(entry));
			entry = emptyPartyDraft();
		} else if (element.name === EU_XML.ROOT && !element.parent) {
			generationDate = element.attributes[EU_XML.GENERATION_DATE];
		} else {
			entityField(entry, element);
		}
	});
	const publishedAt = timestamp(generationDate, 'The EU generation date');
	return {
		version: publishedAt.toISOString(),
		publishedAt,
		declaredRecordCount: null,
		parties,
	};
};
