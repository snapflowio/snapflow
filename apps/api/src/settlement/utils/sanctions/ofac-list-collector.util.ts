/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	OFAC_FORMAT,
	OFAC_XML,
} from '../../constants/sanctions-list-formats.constants';
import { SanctionedPartyKind } from '../../enums/sanctions/sanctioned-party-kind.enum';
import type {
	ParsedSanctionsList,
	SanctionedPartyRecord,
} from '../../types/sanctions.types';
import { listedEvmAddress } from './listed-evm-address.util';
import {
	emptyPartyDraft,
	nameFromParts,
	sanctionedPartyRecord,
} from './sanctioned-party-draft.util';
import {
	isoDate,
	patternDate,
	recordCount,
	yearsInText,
} from './sanctions-list-date.util';
import type { XmlElement } from './xml-element-walker.util';

interface NameParts {
	first: string;
	last: string;
}

interface IdState {
	type: string;
	number: string;
}

const emptyNameParts = (): NameParts => ({ first: '', last: '' });

const emptyId = (): IdState => ({ type: '', number: '' });

function placeCountry(place: string): string {
	return place.split(OFAC_FORMAT.PLACE_SEPARATOR).at(-1) ?? '';
}

export class OfacListCollector {
	private publishDate = '';
	private recordCount = '';
	private entry = emptyPartyDraft();
	private primary = emptyNameParts();
	private aka = emptyNameParts();
	private id = emptyId();
	private readonly parties: SanctionedPartyRecord[] = [];

	element({ name, parent, text }: XmlElement): void {
		if (parent === OFAC_XML.PUBLISH_INFORMATION) {
			this.publishInformation(name, text);
		} else if (parent === OFAC_XML.ENTRY) {
			this.entryField(name, text);
		} else if (parent === OFAC_XML.AKA) {
			this.nameField(this.aka, name, text);
		} else if (parent === OFAC_XML.ID) {
			this.idField(name, text);
		} else if (name === OFAC_XML.COUNTRY) {
			this.country(parent, text);
		}
		this.listItem(name, parent, text);
	}

	list(): ParsedSanctionsList {
		const publishedAt = patternDate(
			this.publishDate,
			OFAC_FORMAT.PUBLISH_DATE_PATTERN,
			OFAC_FORMAT.PUBLISH_DATE_ORDER,
			'The OFAC publish date'
		);
		return {
			version: isoDate(publishedAt),
			publishedAt,
			declaredRecordCount: recordCount(
				this.recordCount,
				'The OFAC record count'
			),
			parties: this.parties,
		};
	}

	private publishInformation(name: string, text: string): void {
		if (name === OFAC_XML.PUBLISH_DATE) this.publishDate = text;
		if (name === OFAC_XML.RECORD_COUNT) this.recordCount = text;
	}

	private entryField(name: string, text: string): void {
		if (name === OFAC_XML.UID) this.entry.entryId = text;
		if (name === OFAC_XML.TYPE) {
			this.entry.kind = OFAC_FORMAT.KIND.get(text) ?? SanctionedPartyKind.OTHER;
		}
		this.nameField(this.primary, name, text);
	}

	private nameField(parts: NameParts, name: string, text: string): void {
		if (name === OFAC_XML.FIRST_NAME) parts.first = text;
		if (name === OFAC_XML.LAST_NAME) parts.last = text;
	}

	private idField(name: string, text: string): void {
		if (name === OFAC_XML.ID_TYPE) this.id.type = text;
		if (name === OFAC_XML.ID_NUMBER) this.id.number = text;
	}

	private country(parent: string | undefined, text: string): void {
		if (parent === OFAC_XML.NATIONALITY) this.entry.nationalities.push(text);
		if (parent === OFAC_XML.CITIZENSHIP) {
			this.entry.nationalities.push(text);
			this.entry.countries.push(text);
		}
		if (parent === OFAC_XML.ADDRESS) this.entry.countries.push(text);
	}

	private listItem(
		name: string,
		parent: string | undefined,
		text: string
	): void {
		if (name === OFAC_XML.PROGRAM) this.entry.programs.push(text);
		if (name === OFAC_XML.DATE_OF_BIRTH) {
			this.entry.dobYears.push(...yearsInText(text));
		}
		if (name === OFAC_XML.PLACE_OF_BIRTH) {
			this.entry.countries.push(placeCountry(text));
		}
		if (name === OFAC_XML.AKA) this.closeAka();
		if (name === OFAC_XML.ID && parent === OFAC_XML.ID_LIST) this.closeId();
		if (name === OFAC_XML.ENTRY) this.closeEntry();
	}

	private closeAka(): void {
		this.entry.aliases.push(nameFromParts([this.aka.first, this.aka.last]));
		this.aka = emptyNameParts();
	}

	private closeId(): void {
		const { type, number } = this.id;
		if (type.startsWith(OFAC_FORMAT.DIGITAL_CURRENCY_ID_TYPE_PREFIX)) {
			const listed = listedEvmAddress(
				type.slice(OFAC_FORMAT.DIGITAL_CURRENCY_ID_TYPE_PREFIX.length),
				number
			);
			if (listed) this.entry.addresses.push(listed);
		}
		this.id = emptyId();
	}

	private closeEntry(): void {
		this.entry.primaryNames.push(
			nameFromParts([this.primary.first, this.primary.last])
		);
		this.parties.push(sanctionedPartyRecord(this.entry));
		this.entry = emptyPartyDraft();
		this.primary = emptyNameParts();
	}
}
