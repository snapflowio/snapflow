/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import * as z from 'zod';
import type { CursorPage } from '../../../common/dto/cursor-page.dto';
import { CommonErrorCode } from '../../../common/enums/common-error-code.enum';
import { commonApiError } from '../../../common/utils/error/api-error.util';
import { isValidUuid } from '../../../common/utils/uuid.util';
import { parseDatabaseTimestamp } from '../../../infra/database/utils/database-time.util';
import type { BillingSandboxUsageDto } from '../../dto/billing-sandbox-usage.dto';
import {
	type SandboxUsageKeyset,
	type SandboxUsageRow,
	SandboxUsageSort,
} from '../../queries/sandbox-usage.query';

const SIGNED_INTEGER_PATTERN = /^-?\d+$/;

const SORT_VALUE_SCHEMAS = {
	[SandboxUsageSort.TOTAL]: z.string().regex(SIGNED_INTEGER_PATTERN),
	[SandboxUsageSort.LAST_ACTIVITY]: z
		.string()
		.refine((value) => !Number.isNaN(Date.parse(value))),
} as const satisfies Record<SandboxUsageSort, z.ZodType<string>>;

const SANDBOX_USAGE_CURSOR_SCHEMA = z.strictObject({
	sort: z.enum(SandboxUsageSort),
	value: z.string(),
	sandboxId: z.string().refine(isValidUuid),
});

type SandboxUsageCursor = z.output<typeof SANDBOX_USAGE_CURSOR_SCHEMA>;

export function sandboxUsagePage(
	rows: readonly SandboxUsageRow[],
	limit: number,
	sort: SandboxUsageSort
): CursorPage<BillingSandboxUsageDto> {
	const items = rows.slice(0, limit).map(toSandboxUsageDto);
	const last = items.at(-1);
	return {
		items,
		nextCursor:
			rows.length > limit && last
				? encodeSandboxUsageCursor({
						sort,
						value: sortValue(last, sort),
						sandboxId: last.sandboxId,
					})
				: null,
	};
}

export function decodeSandboxUsageCursor(
	cursor: string,
	sort: SandboxUsageSort
): SandboxUsageKeyset {
	const decoded = SANDBOX_USAGE_CURSOR_SCHEMA.safeParse(cursorJson(cursor));
	if (
		!decoded.success ||
		decoded.data.sort !== sort ||
		!SORT_VALUE_SCHEMAS[sort].safeParse(decoded.data.value).success
	) {
		throw new BadRequestException(
			commonApiError(CommonErrorCode.CURSOR_INVALID)
		);
	}
	return { value: decoded.data.value, sandboxId: decoded.data.sandboxId };
}

export function toSandboxUsageDto(
	row: SandboxUsageRow
): BillingSandboxUsageDto {
	return {
		sandboxId: row.sandboxId,
		sandboxName: row.sandboxName ?? undefined,
		totalMicroUsd: row.totalMicroUsd,
		lineCount: row.lineCount,
		firstServiceStart: parseDatabaseTimestamp(
			row.firstServiceStart
		).toISOString(),
		lastServiceThrough: parseDatabaseTimestamp(
			row.lastServiceThrough
		).toISOString(),
		evidence: row.evidence,
	};
}

function encodeSandboxUsageCursor(cursor: SandboxUsageCursor): string {
	return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

function cursorJson(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		throw new BadRequestException(
			commonApiError(CommonErrorCode.CURSOR_INVALID)
		);
	}
}

function sortValue(
	usage: BillingSandboxUsageDto,
	sort: SandboxUsageSort
): string {
	return sort === SandboxUsageSort.TOTAL
		? usage.totalMicroUsd
		: usage.lastServiceThrough;
}
