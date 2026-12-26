/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	UK_FORMAT,
	UK_XML,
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
import { isoDate, patternDate, yearsInText } from './sanctions-list-date.util';
import { walkXmlElements, type XmlElement } from './xml-element-walker.util';

const NAME_PARTS: readonly string[] = UK_XML.NAME_PARTS;

interface NameState {
	parts: string[];
	type: string;
}

const emptyName = (): NameState => ({ parts: [], type: '' });

function designationField(
	entry: SanctionedPartyDraft,
	name: string,
	text: string
): void {
	if (name === UK_XML.UNIQUE_ID) entry.entryId = text;
	if (name === UK_XML.REGIME_NAME) entry.programs.push(text);
	if (name === UK_XML.KIND) {
		entry.kind = UK_FORMAT.KIND.get(text) ?? SanctionedPartyKind.OTHER;
	}
	if (name === UK_XML.OTHER_INFORMATION) {
		entry.addresses.push(...listedEvmAddressesInText(text));
	}
}

function detailField(
	entry: SanctionedPartyDraft,
	name: string,
	text: string
): void {
	if (name === UK_XML.NON_LATIN_NAME) entry.aliases.push(text);
	if (name === UK_XML.DOB) entry.dobYears.push(...yearsInText(text));
	if (name === UK_XML.NATIONALITY) entry.nationalities.push(text);
	if (name === UK_XML.ADDRESS_COUNTRY || name === UK_XML.COUNTRY_OF_BIRTH) {
		entry.countries.push(text);
	}
}

function nameField(state: NameState, name: string, text: string): void {
	const index = NAME_PARTS.indexOf(name);
	if (index >= 0) state.parts[index] = text;
	if (name === UK_XML.NAME_TYPE) state.type = text;
}

function closeName(
	entry: SanctionedPartyDraft,
	{ parts, type }: NameState
): void {
	const fullName = nameFromParts(parts);
	if (type.toLowerCase() === UK_FORMAT.PRIMARY_NAME_TYPE) {
		entry.primaryNames.push(fullName);
	} else {
		entry.aliases.push(fullName);
	}
}

export const parseUkList: SanctionsListParser = async (chunks) => {
	const parties: SanctionedPartyRecord[] = [];
	let entry = emptyPartyDraft();
	let name = emptyName();
	let dateGenerated = '';
	await walkXmlElements(
		chunks,
		({ name: element, parent, text }: XmlElement) => {
			if (parent === UK_XML.ROOT && element === UK_XML.DATE_GENERATED) {
				dateGenerated = text;
			} else if (element === UK_XML.DESIGNATION) {
				parties.push(sanctionedPartyRecord(entry));
				entry = emptyPartyDraft();
			} else if (parent === UK_XML.DESIGNATION) {
				designationField(entry, element, text);
			} else if (parent === UK_XML.NAME) {
				nameField(name, element, text);
			} else if (element === UK_XML.NAME) {
				closeName(entry, name);
				name = emptyName();
			} else {
				detailField(entry, element, text);
			}
		}
	);
	const publishedAt = patternDate(
		dateGenerated,
		UK_FORMAT.DATE_GENERATED_PATTERN,
		UK_FORMAT.DATE_GENERATED_ORDER,
		'The UK generation date'
	);
	return {
		version: isoDate(publishedAt),
		publishedAt,
		declaredRecordCount: null,
		parties,
	};
};
