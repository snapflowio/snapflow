/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DepositCaps } from '@snapflow/contracts/escrow';
import {
	pageLimit,
	queryArray,
} from '@snapflow/schemas/common/fields/query.field';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableInteger } from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { ESCROW_EVENT_QUERY } from '../constants/escrow.constants';
import type { EscrowEvent } from '../entities/escrow-event.entity';
import { escrowDepositLimitSchema } from '../enums/escrow-deposit-limit.enum';
import { escrowEventKindSchema } from '../enums/escrow-event-kind.enum';
import { settlementPartySchema } from '../enums/settlement-party.enum';
import type { EscrowWindows } from '../services/chain/escrow-terms.service';
import { partiesOf } from '../utils/settlement-party.util';
import { autoSweepSchema } from './auto-sweep.dto';
import { evmAddress } from './fields/evm.field';
import { settlementPartyPageQueryShape } from './settlement-party-query.dto';

export const escrowWindowsSchema = contract(
	'EscrowWindows',
	z.object({
		withdrawalDelaySeconds: z.int().meta({
			description:
				'Seconds a requested withdrawal stays claimable by hosts before it can be completed, on the unfrozen clock',
		}),
		claimWindowSeconds: z.int().meta({
			description:
				'Seconds vouchers a signer key stamped before its expiry stay claimable after it',
		}),
		signerThawSeconds: z.int().meta({
			description:
				'Seconds a thawing signer stays valid before it can be revoked',
		}),
		payoutChangeDelaySeconds: z.int().meta({
			description:
				"Seconds a host key's scheduled payout address change waits before it takes effect, while the current payout address can cancel it",
		}),
	})
);

export type EscrowWindowsDto = z.input<typeof escrowWindowsSchema>;

export function toEscrowWindowsDto(windows: EscrowWindows): EscrowWindowsDto {
	return { ...windows };
}

export const escrowDepositCapsSchema = contract(
	'EscrowDepositCaps',
	z.object({
		perTeamMicroUsd: decimalString.meta({
			description:
				'Most a team wallet may hold in the escrow, free, pending and frozen together, in micro-USD',
		}),
		totalMicroUsd: decimalString.meta({
			description: 'Most the escrow may hold across every team, in micro-USD',
		}),
	})
);

export type EscrowDepositCapsDto = z.input<typeof escrowDepositCapsSchema>;

export function toEscrowDepositCapsDto(
	caps: DepositCaps
): EscrowDepositCapsDto {
	return {
		perTeamMicroUsd: caps.perAccount.toString(),
		totalMicroUsd: caps.total.toString(),
	};
}

export const escrowAccountSchema = contract(
	'EscrowAccount',
	z.object({
		chainId: z.int().meta({ description: 'EIP-155 chain id' }),
		escrowAddress: evmAddress,
		usdcAddress: evmAddress,
		teamWalletAddress: evmAddress
			.nullable()
			.meta({ description: 'The team wallet, once created' }),
		freeMicroUsd: decimalString.meta({
			description:
				'Free balance of the team wallet, in micro-USD, as of the indexed block; a withdrawal of it is requested first',
		}),
		pendingMicroUsd: decimalString.meta({
			description:
				'Requested for withdrawal and not paid out yet, in micro-USD; hosts can still claim it until it unlocks',
		}),
		withdrawalUnlockAt: nullableTimestamp.meta({
			description:
				'When the pending withdrawal can be completed, on the escrow unfrozen clock',
		}),
		withdrawalUnlocksInSeconds: nullableInteger.meta({
			description:
				'Seconds until the pending withdrawal can be completed, on the escrow unfrozen clock; 0 once it can, null without a pending withdrawal',
		}),
		withdrawalRequestedAt: nullableTimestamp.meta({
			description:
				'Block time of the latest withdrawal request while one is pending; null without a pending withdrawal',
		}),
		withdrawalAvailableAt: nullableTimestamp.meta({
			description:
				'Wall-clock estimate of when the pending withdrawal can be completed; null without a pending withdrawal, and while escrow claims are frozen or the team wallet is blocked, since the unlock clock is paused then',
		}),
		withdrawalCancellable: z.boolean().meta({
			description:
				'True when a withdrawal is pending and the team wallet can cancel it, returning it to the free balance',
		}),
		outstandingMicroUsd: decimalString.meta({
			description:
				'What Snapflow issued from the team wallet across all its payment channels that claims have not paid yet, in micro-USD',
		}),
		availableMicroUsd: decimalString.meta({
			description:
				'Free less what is outstanding: what new usage and vouchers may still draw on, in micro-USD; a requested withdrawal stops counting at once',
		}),
		burnMicroUsdPerHour: decimalString.meta({
			description:
				"What the organization's sandboxes and Snapflow storage cost an hour as they are now, in micro-USD",
		}),
		runwaySeconds: z.string().nullable().meta({
			description:
				'Seconds the available balance lasts at the current burn, as a decimal string; null while nothing burns. Warnings go out at 24 hours and at 1 hour',
		}),
		frozenMicroUsd: decimalString.meta({
			description: 'Value frozen while the address was blocked, in micro-USD',
		}),
		sanctionsHeldMicroUsd: decimalString.meta({
			description:
				'Free balance deposited by a sanctioned third-party payer and held for compliance review; it does not count as available until released, in micro-USD',
		}),
		blockedAt: nullableTimestamp.meta({
			description:
				'When the block in force on the team wallet began; null when it is not blocked',
		}),
		blockedUntil: nullableTimestamp.meta({
			description:
				'When the block in force lapses by itself; null when the team wallet is not blocked',
		}),
		depositRoomMicroUsd: decimalString.meta({
			description:
				'Micro-USD the team wallet can still deposit under the escrow deposit caps; 0 while deposits are closed, paused or the escrow is insolvent',
		}),
		depositLimit: escrowDepositLimitSchema.meta({
			description:
				'What sets depositRoomMicroUsd: team_cap when the per-team cap binds, total_cap when the escrow-wide cap binds, closed while deposits are paused, the escrow is insolvent or the team wallet is blocked',
		}),
		depositCaps: escrowDepositCapsSchema,
		autoSweep: autoSweepSchema.meta({
			description:
				'Auto sweep of USDC sent straight to the team wallet into its escrow balance',
		}),
		windows: escrowWindowsSchema,
		indexedThroughBlock: nullableInteger.meta({
			description: 'Last chain block whose escrow events are indexed',
		}),
	})
);

export type EscrowAccountDto = z.input<typeof escrowAccountSchema>;

const escrowEventSchema = contract(
	'EscrowEvent',
	z.object({
		id: z.uuid(),
		kind: escrowEventKindSchema,
		parties: z.array(settlementPartySchema).meta({
			description: 'The roles the organization played in the event',
		}),
		blockNumber: z.int(),
		blockTimestamp: z.iso.datetime(),
		transactionHash: z.string(),
		logIndex: z.int(),
		args: z.record(z.string(), z.string()).meta({
			description:
				'Decoded event arguments; integers (USDC amounts in micro-USD, unix seconds) are decimal strings',
		}),
	})
);

export type EscrowEventDto = z.input<typeof escrowEventSchema>;

export function toEscrowEventDto(
	event: EscrowEvent,
	organizationId: string
): EscrowEventDto {
	return {
		id: event.id,
		kind: event.kind,
		parties: partiesOf(event, organizationId),
		blockNumber: event.blockNumber,
		blockTimestamp: event.blockTimestamp.toISOString(),
		transactionHash: event.transactionHash,
		logIndex: event.logIndex,
		args: event.args,
	};
}

export const escrowEventPageSchema = cursorPage(
	'EscrowEventPage',
	escrowEventSchema
);

export type EscrowEventPageDto = z.input<typeof escrowEventPageSchema>;

export const listEscrowEventsQuerySchema = z.strictObject({
	...settlementPartyPageQueryShape,
	limit: pageLimit(ESCROW_EVENT_QUERY),
	kind: queryArray(escrowEventKindSchema).meta({
		description: 'Only events of these kinds',
	}),
});

export type ListEscrowEventsQueryDto = z.output<
	typeof listEscrowEventsQuerySchema
>;
