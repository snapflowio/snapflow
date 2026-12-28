/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { parse, YAMLError } from 'yaml';
import * as z from 'zod';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';

const SOURCE_EXCERPT_SEPARATOR = ':\n';

const draftSchema = z.object({
	services: z
		.record(z.string(), z.object({ image: z.string().optional() }).nullable())
		.nullish(),
});

export interface ComposeServiceSummary {
	name: string;
	image: string | null;
}

export function draftServices(composeFile: string): ComposeServiceSummary[] {
	const draft = draftSchema.safeParse(parseYaml(composeFile));
	if (!draft.success) {
		throw COMPOSE_ERRORS.fileUnreadable('its services are not a list of names');
	}
	return Object.entries(draft.data.services ?? {}).map(([name, service]) => ({
		name,
		image: service?.image ?? null,
	}));
}

function parseYaml(content: string): unknown {
	try {
		return parse(content, { merge: true, logLevel: 'error' }) ?? {};
	} catch (error) {
		if (!(error instanceof YAMLError)) throw error;
		const [reason = error.message] = error.message.split(
			SOURCE_EXCERPT_SEPARATOR,
			1
		);
		throw COMPOSE_ERRORS.fileUnreadable(reason);
	}
}
