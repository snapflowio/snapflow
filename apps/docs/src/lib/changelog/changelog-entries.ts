/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type CollectionEntry, getCollection } from 'astro:content';
import { CHANGELOG, CHANGELOG_AREA_LABELS } from '../../config/changelog';

type ChangelogEntry = CollectionEntry<'changelog'>;

export type PublishedChangelogEntry = ChangelogEntry & {
	data: ChangelogEntry['data'] & { date: Date };
};

export interface ChangelogMonth {
	readonly label: string;
	readonly entries: readonly PublishedChangelogEntry[];
}

const MONTH_FORMAT = new Intl.DateTimeFormat(CHANGELOG.LOCALE, {
	month: 'long',
	year: 'numeric',
	timeZone: CHANGELOG.TIME_ZONE,
});

const DAY_FORMAT = new Intl.DateTimeFormat(CHANGELOG.LOCALE, {
	month: 'long',
	day: 'numeric',
	year: 'numeric',
	timeZone: CHANGELOG.TIME_ZONE,
});

function isPublished(entry: ChangelogEntry): entry is PublishedChangelogEntry {
	return entry.data.date !== undefined;
}

export async function publishedChangelog(): Promise<PublishedChangelogEntry[]> {
	return (await getCollection('changelog'))
		.filter(isPublished)
		.toSorted(
			(left, right) => right.data.date.getTime() - left.data.date.getTime()
		);
}

export function changelogMonths(
	entries: readonly PublishedChangelogEntry[]
): ChangelogMonth[] {
	const months = new Map<string, PublishedChangelogEntry[]>();
	for (const entry of entries) {
		const label = MONTH_FORMAT.format(entry.data.date);
		months.set(label, [...(months.get(label) ?? []), entry]);
	}
	return [...months].map(([label, monthEntries]) => ({
		label,
		entries: monthEntries,
	}));
}

export function changelogDetails({ data }: PublishedChangelogEntry): string {
	return [
		DAY_FORMAT.format(data.date),
		data.areas.map((area) => CHANGELOG_AREA_LABELS[area]).join(', '),
		...(data.breaking ? [CHANGELOG.BREAKING_LABEL] : []),
	].join(CHANGELOG.DETAIL_SEPARATOR);
}
