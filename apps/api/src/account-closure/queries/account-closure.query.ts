/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { type EntityManager, raw } from '@mikro-orm/postgresql';
import {
	ORGANIZATION_ROLE,
	ORGANIZATION_ROLE_SEPARATOR,
} from '@snapflow/organization-access';
import type { Address } from 'viem';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import { DeletedAccount } from '../../legal/entities/deleted-account.entity';
import { enqueueRealtimeOutboxEvent } from '../../notification/utils/realtime-outbox.util';
import type { User } from '../../user/entities/user.entity';
import {
	ACCOUNT_CLOSURE_FACET,
	AccountClosureEvents,
	type AccountClosureFacet,
	accountDeletedNoticeKey,
} from '../constants/account-closure.constants';
import { AccountClosure } from '../entities/account-closure.entity';
import { AccountDeletedNoticeEvent } from '../events/account-deleted-notice.event';
import { AccountDeletionScheduledNoticeEvent } from '../events/account-deletion-scheduled-notice.event';

type ClosureColumn = Exclude<keyof AccountClosure, 'userId'>;

export interface ForfeitWaiver {
	amount: MicroUsd;
	acceptedAt: Date;
}

export interface ScheduledClosure {
	scheduledAt: Date;
	expiresAt: Date;
	destinationAddress: Address;
}

export interface ContractEnd {
	contractEndedAt: Date;
	exportUntil: Date;
}

const FACET_COLUMNS = {
	[ACCOUNT_CLOSURE_FACET.CONTRACT_ENDED]: ['contractEndedAt', 'exportUntil'],
	[ACCOUNT_CLOSURE_FACET.SCHEDULED]: [
		'scheduledAt',
		'expiresAt',
		'destinationAddress',
	],
	[ACCOUNT_CLOSURE_FACET.DELETING]: [
		'deletingAt',
		'deletionAttemptId',
		'email',
		'forfeitMicroUsd',
		'forfeitAcceptedAt',
	],
} as const satisfies Record<AccountClosureFacet, readonly ClosureColumn[]>;

const FACETS = Object.values(ACCOUNT_CLOSURE_FACET);

const CONTRACT_ENDED_SOLE_OWNER_SQL = `SELECT closure."userId" AS "userId"
	FROM account_closure closure
	JOIN member ON member."userId" = closure."userId"
	WHERE member."organizationId" = ?
	  AND ? = ANY(string_to_array(member.role, ?))
	  AND closure."contractEndedAt" IS NOT NULL
	  AND NOT EXISTS (
		SELECT 1
		FROM member AS co_owner
		WHERE co_owner."organizationId" = member."organizationId"
		  AND co_owner."userId" <> member."userId"
		  AND ? = ANY(string_to_array(co_owner.role, ?))
	  )
	FOR UPDATE OF closure`;

const CONTRACT_ENDED_SQL = `SELECT closure."exportUntil" AS "exportUntil"
	FROM account_closure closure
	WHERE closure."userId" = ?
	  AND closure."contractEndedAt" IS NOT NULL
	FOR SHARE`;

const CONTRACT_ENDED_FOR_UPDATE_SQL = `SELECT closure."userId" AS "userId"
	FROM account_closure closure
	WHERE closure."userId" = ?
	  AND closure."contractEndedAt" IS NOT NULL
	FOR UPDATE`;

const MISSING_TOMBSTONES_SQL = `INSERT INTO deleted_account ("userId")
	SELECT DISTINCT acceptance."userId"
	FROM legal_acceptance acceptance
	WHERE NOT EXISTS (SELECT 1 FROM "user" account WHERE account.id = acceptance."userId")
	  AND NOT EXISTS (SELECT 1 FROM account_closure closure WHERE closure."userId" = acceptance."userId")
	ON CONFLICT ("userId") DO NOTHING`;

const HOLD_WHILE_IDLE_SQL = 'SET LOCAL idle_in_transaction_session_timeout = 0';

const LOCK_CLOSURE_SQL =
	'SELECT 1 FROM account_closure WHERE "userId" = ? FOR UPDATE';

const DELETION_ATTEMPT_OF_LIVE_USER =
	'"deletionAttemptId" = ? AND EXISTS (SELECT 1 FROM "user" account WHERE account.id = account_closure."userId")';

function markerColumn(facet: AccountClosureFacet): ClosureColumn {
	return FACET_COLUMNS[facet][0];
}

export function findAccountClosure(
	manager: EntityManager,
	userId: string
): Promise<AccountClosure | null> {
	return manager.findOne(
		AccountClosure,
		{ userId },
		{ disableIdentityMap: true }
	);
}

export function accountClosuresAfter(
	manager: EntityManager,
	after: string | null,
	limit: number,
	contractEndDueBy?: Date
): Promise<AccountClosure[]> {
	return manager.find(
		AccountClosure,
		{
			...(after === null ? {} : { userId: { $gt: after } }),
			...(contractEndDueBy ? { exportUntil: { $lte: contractEndDueBy } } : {}),
		},
		{ orderBy: { userId: 'asc' }, limit, disableIdentityMap: true }
	);
}

async function setFacet(
	manager: EntityManager,
	userId: string,
	values: Partial<Pick<AccountClosure, ClosureColumn>>
): Promise<void> {
	await manager
		.createQueryBuilder(AccountClosure)
		.insert({ userId, ...values })
		.onConflict(['userId'])
		.merge(Object.keys(values) as ClosureColumn[])
		.execute('run');
}

function keepFirst(column: ClosureColumn) {
	return raw(`coalesce(account_closure."${column}", excluded."${column}")`);
}

export async function recordContractEnd(
	manager: EntityManager,
	userId: string,
	contractEnd: ContractEnd
): Promise<ContractEnd> {
	await manager
		.createQueryBuilder(AccountClosure)
		.insert({ userId, ...contractEnd })
		.onConflict(['userId'])
		.merge(
			Object.fromEntries(
				FACET_COLUMNS[ACCOUNT_CLOSURE_FACET.CONTRACT_ENDED].map((column) => [
					column,
					keepFirst(column),
				])
			)
		)
		.execute('run');
	const closure = await findAccountClosure(manager, userId);
	return closure?.contractEndedAt && closure.exportUntil
		? {
				contractEndedAt: closure.contractEndedAt,
				exportUntil: closure.exportUntil,
			}
		: contractEnd;
}

export function recordSchedule(
	manager: EntityManager,
	{ id: userId, email }: Pick<User, 'id' | 'email'>,
	schedule: ScheduledClosure
): Promise<void> {
	return manager.transactional(async (transaction) => {
		await setFacet(transaction, userId, schedule);
		await enqueueRealtimeOutboxEvent(
			transaction,
			{
				topic: AccountClosureEvents.SCHEDULED_NOTICE,
				...new AccountDeletionScheduledNoticeEvent(
					userId,
					email,
					schedule.scheduledAt.toISOString(),
					schedule.expiresAt.toISOString(),
					schedule.destinationAddress
				),
			},
			`${AccountClosureEvents.SCHEDULED_NOTICE}:${userId}:${schedule.scheduledAt.getTime()}`
		);
	});
}

export interface DeletionAttempt {
	deletionAttemptId: string;
	deletingAt: Date;
	email: string;
	waiver: ForfeitWaiver | null;
}

export function markDeleting(
	manager: EntityManager,
	userId: string,
	deleting: DeletionAttempt
): Promise<void> {
	return setFacet(manager, userId, {
		deletingAt: deleting.deletingAt,
		deletionAttemptId: deleting.deletionAttemptId,
		email: deleting.email,
		forfeitMicroUsd: deleting.waiver?.amount.toString() ?? null,
		forfeitAcceptedAt: deleting.waiver?.acceptedAt ?? null,
	});
}

export async function clearFacet(
	manager: EntityManager,
	userId: string,
	facet: AccountClosureFacet,
	condition = 'true',
	parameters: readonly string[] = []
): Promise<void> {
	const others = FACETS.filter((other) => other !== facet)
		.map((other) => `"${markerColumn(other)}" IS NULL`)
		.join(' AND ');
	const cleared = FACET_COLUMNS[facet]
		.map((column) => `"${column}" = NULL`)
		.join(', ');
	await manager.transactional(async (transaction) => {
		await transaction.execute(LOCK_CLOSURE_SQL, [userId]);
		await transaction.execute(
			`DELETE FROM account_closure WHERE "userId" = ? AND ${others} AND ${condition}`,
			[userId, ...parameters]
		);
		await transaction.execute(
			`UPDATE account_closure SET ${cleared} WHERE "userId" = ? AND ${condition}`,
			[userId, ...parameters]
		);
	});
}

export function clearDeletionAttemptOfLiveUser(
	manager: EntityManager,
	userId: string,
	deletionAttemptId: string
): Promise<void> {
	return clearFacet(
		manager,
		userId,
		ACCOUNT_CLOSURE_FACET.DELETING,
		DELETION_ATTEMPT_OF_LIVE_USER,
		[deletionAttemptId]
	);
}

export async function lockAccountClosure(
	transaction: EntityManager,
	userId: string
): Promise<AccountClosure | null> {
	await transaction.execute(HOLD_WHILE_IDLE_SQL);
	return transaction.findOne(
		AccountClosure,
		{ userId },
		{ lockMode: LockMode.PESSIMISTIC_WRITE, disableIdentityMap: true }
	);
}

export async function contractEndedForShare(
	transaction: EntityManager,
	userId: string
): Promise<Pick<ContractEnd, 'exportUntil'> | null> {
	const [ended] = await transaction.execute<{ exportUntil: string | null }[]>(
		CONTRACT_ENDED_SQL,
		[userId]
	);
	return ended?.exportUntil
		? { exportUntil: new Date(ended.exportUntil) }
		: null;
}

export async function reinstateContractEndedSoleOwner(
	transaction: EntityManager,
	organizationId: string
): Promise<string | null> {
	const owner = [ORGANIZATION_ROLE.OWNER, ORGANIZATION_ROLE_SEPARATOR];
	const [soleOwner] = await transaction.execute<
		Pick<AccountClosure, 'userId'>[]
	>(CONTRACT_ENDED_SOLE_OWNER_SQL, [organizationId, ...owner, ...owner]);
	if (!soleOwner) return null;
	await clearFacet(
		transaction,
		soleOwner.userId,
		ACCOUNT_CLOSURE_FACET.CONTRACT_ENDED
	);
	return soleOwner.userId;
}

export async function reinstateContractEndedAccount(
	transaction: EntityManager,
	userId: string
): Promise<boolean> {
	const rows = await transaction.execute<Pick<AccountClosure, 'userId'>[]>(
		CONTRACT_ENDED_FOR_UPDATE_SQL,
		[userId]
	);
	if (rows.length === 0) return false;
	await clearFacet(transaction, userId, ACCOUNT_CLOSURE_FACET.CONTRACT_ENDED);
	return true;
}

export async function contractEndDue(
	manager: EntityManager,
	userId: string,
	now: Date
): Promise<boolean> {
	const closure = await findAccountClosure(manager, userId);
	return Boolean(closure?.exportUntil && closure.exportUntil <= now);
}

export function finalizeDeletedAccount(
	manager: EntityManager,
	userId: string
): Promise<void> {
	return manager.transactional(async (transaction) => {
		const closure = await transaction.findOne(
			AccountClosure,
			{ userId },
			{
				lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
				disableIdentityMap: true,
			}
		);
		if (!closure && (await findAccountClosure(transaction, userId))) return;
		await recordDeletedAccount(transaction, userId, closure);
	});
}

export async function recordDeletedAccount(
	transaction: EntityManager,
	userId: string,
	closure: AccountClosure | null
): Promise<void> {
	await transaction
		.createQueryBuilder(DeletedAccount)
		.insert({
			userId,
			forfeitedMicroUsd: closure?.forfeitMicroUsd ?? null,
			forfeitAcceptedAt: closure?.forfeitAcceptedAt ?? null,
		})
		.onConflict(['userId'])
		.ignore()
		.execute('run');
	if (!closure) return;
	await transaction.nativeDelete(AccountClosure, { userId });
	if (!closure.email) return;
	await enqueueRealtimeOutboxEvent(
		transaction,
		{
			topic: AccountClosureEvents.DELETED_NOTICE,
			...new AccountDeletedNoticeEvent(
				userId,
				closure.email,
				closure.forfeitMicroUsd,
				closure.forfeitAcceptedAt?.toISOString() ?? null
			),
		},
		accountDeletedNoticeKey(userId)
	);
}

export async function writeMissingTombstones(
	manager: EntityManager
): Promise<void> {
	await manager.execute(MISSING_TOMBSTONES_SQL);
}
