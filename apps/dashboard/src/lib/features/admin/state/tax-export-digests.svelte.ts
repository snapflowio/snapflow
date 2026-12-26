/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { TAX_EXPORT_DIGEST_PATTERN } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { PersistedState } from 'runed';
import * as z from 'zod';
import type { TaxYearFile } from '#lib/api/admin/tax.ts';

const DIGESTS_STORAGE_KEY = 'snapflow-tax-export-digests';
const FILE_KEY_SEPARATOR = ':';

const storedDigestsSchema = z
	.record(z.string(), z.string().regex(TAX_EXPORT_DIGEST_PATTERN))
	.catch({});

type StoredDigests = z.infer<typeof storedDigestsSchema>;

const digestsSerializer = {
	serialize: JSON.stringify,
	deserialize: (stored: string): StoredDigests => {
		try {
			return storedDigestsSchema.parse(JSON.parse(stored));
		} catch {
			return {};
		}
	},
};

function fileKey({ year, informationReturn, part }: TaxYearFile): string {
	return [year, informationReturn, part].join(FILE_KEY_SEPARATOR);
}

export class TaxExportDigests {
	readonly #stored = new PersistedState<StoredDigests>(
		DIGESTS_STORAGE_KEY,
		{},
		{ serializer: digestsSerializer }
	);

	of(file: TaxYearFile): string | undefined {
		return this.#stored.current[fileKey(file)];
	}

	remember(file: TaxYearFile, digest: string): void {
		this.#stored.current = {
			...this.#stored.current,
			[fileKey(file)]: digest,
		};
	}

	forget(file: TaxYearFile): void {
		const forgotten = fileKey(file);
		this.#stored.current = Object.fromEntries(
			Object.entries(this.#stored.current).filter(([key]) => key !== forgotten)
		);
	}
}
