/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
	UnprocessableEntityException,
} from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import {
	SANCTIONS_REGION_REPEAT,
	SanctionsCaseErrorCode,
} from '../../constants/sanctions.constants';
import { SanctionsEvents } from '../../constants/sanctions-events.constants';
import { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import {
	OPEN_SANCTIONS_CASE_STATUSES,
	SanctionsCase,
} from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsRejection } from '../../entities/sanctions/sanctions-rejection.entity';
import { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { SanctionsAppealDecision } from '../../enums/sanctions/sanctions-appeal-decision.enum';
import { SanctionsCaseDecision } from '../../enums/sanctions/sanctions-case-decision.enum';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import type { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { SanctionsCaseChangedEvent } from '../../events/sanctions-case-changed.event';
import { ownedOrganizationIds } from '../../queries/sanctions/member-organizations.query';
import { decideOpenAppeals } from '../../queries/sanctions/sanctions-appeal.query';
import type {
	SanctionsCaseSource,
	SanctionsScreening,
} from '../../types/sanctions.types';
import {
	mergedSources,
	reviewDueAt,
} from '../../utils/sanctions/sanctions-case-review.util';
import {
	DECIDED_STATUS,
	decisionAllowed,
} from '../../utils/sanctions/sanctions-case-transition.util';
import {
	undecidedMatches,
	withDecidedMatches,
} from '../../utils/sanctions/sanctions-decided-match.util';
import { strongerStrength } from '../../utils/sanctions/sanctions-strength.util';

export interface CaseDecisionInput {
	readonly decision: SanctionsCaseDecision;
	readonly note: string;
	readonly reviewedStatus: SanctionsCaseStatus;
	readonly licenceNumber?: string;
}

function caseNotFound(): NotFoundException {
	return new NotFoundException({
		code: SanctionsCaseErrorCode.NOT_FOUND,
		message: 'No sanctions case has this id',
	});
}

function assertDecidable(found: SanctionsCase, input: CaseDecisionInput): void {
	if (found.status !== input.reviewedStatus) {
		throw new ConflictException({
			code: SanctionsCaseErrorCode.CHANGED_SINCE_REVIEW,
			message:
				'Someone else decided this case while you were reviewing it. Read it again before you decide.',
		});
	}
	if (!decisionAllowed(input.decision, found.status)) {
		throw new ConflictException({
			code: SanctionsCaseErrorCode.TRANSITION_INVALID,
			message: `A ${found.status} case cannot be given the decision ${input.decision}`,
		});
	}
	if (
		input.decision === SanctionsCaseDecision.LICENSE &&
		!input.licenceNumber
	) {
		throw new UnprocessableEntityException({
			code: SanctionsCaseErrorCode.LICENCE_REQUIRED,
			message: 'A licence decision needs the licence number',
		});
	}
}

export interface ListedEntry {
	readonly source: SanctionsListSource;
	readonly entryId: string;
}

const REVIEW_ONLY_SUBJECTS: ReadonlySet<SanctionsSubjectKind> = new Set([
	SanctionsSubjectKind.PAYOUT_WALLET,
	SanctionsSubjectKind.PAYOUT_PIN,
]);

const SUBJECT_KINDS: ReadonlySet<string> = new Set(
	Object.values(SanctionsSubjectKind)
);

const PERSON_SUBJECT_TYPES: readonly string[] = [
	SanctionsSubjectKind.USER,
	SANCTIONS_REGION_REPEAT.SUBJECT_REFERENCE,
];

interface CasePerson {
	readonly userId: string;
	readonly subject: SanctionsSubject | null;
}

const DECISIONS_HELD_FOR_SUBJECT: ReadonlySet<SanctionsCaseDecision> = new Set([
	SanctionsCaseDecision.CLEAR,
	SanctionsCaseDecision.LICENSE,
]);

interface CaseFamily {
	readonly found: SanctionsCase;
	readonly subject: SanctionsSubject | null;
	readonly siblings: readonly SanctionsCase[];
}

type ChangedCase = Pick<
	SanctionsCase,
	'id' | 'organizationId' | 'side' | 'strength' | 'status'
>;

type CaseOpening = Pick<
	SanctionsCase,
	'organizationId' | 'side' | 'subjectType' | 'subjectId' | 'strength'
> & { sources: SanctionsCaseSource[] };

@Injectable()
export class SanctionsCaseService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly events: CommittedEventPublisher
	) {}

	async openForSubject(
		manager: EntityManager,
		subject: SanctionsSubject,
		screening: SanctionsScreening,
		organizationIds: readonly (string | null)[]
	): Promise<void> {
		if (screening.strength === null) return;
		const sources = screening.matches.map(
			({ source, entryId, score, contentHash, strength }) => ({
				source,
				entryId,
				score,
				contentHash,
				strength,
			})
		);
		const strength = REVIEW_ONLY_SUBJECTS.has(subject.kind)
			? SanctionsCaseStrength.POSSIBLE
			: screening.strength;
		for (const organizationId of organizationIds) {
			await this.open(manager, {
				organizationId,
				side: subject.side,
				subjectType: subject.kind,
				subjectId: subject.id,
				strength,
				sources,
			});
		}
	}

	async open(manager: EntityManager, opening: CaseOpening): Promise<void> {
		const now = await databaseNow(manager);
		for (;;) {
			const existing = await manager.findOne(
				SanctionsCase,
				{
					organizationId: opening.organizationId,
					subjectType: opening.subjectType,
					subjectId: opening.subjectId,
					status: { $in: [...OPEN_SANCTIONS_CASE_STATUSES] },
				},
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (existing) {
				this.merge(manager, existing, opening, now);
				return;
			}
			const created = await this.createUnlessOpen(manager, opening, now);
			if (created) {
				this.publish(created);
				return;
			}
		}
	}

	private merge(
		manager: EntityManager,
		existing: SanctionsCase,
		opening: CaseOpening,
		now: Date
	): void {
		const strength = strongerStrength(existing.strength, opening.strength);
		const escalated = strength !== existing.strength;
		manager.assign(existing, {
			sources: mergedSources(existing.sources, opening.sources),
			strength,
			...(escalated && existing.status === SanctionsCaseStatus.PENDING_REVIEW
				? { reviewDueAt: this.reviewDue(strength, now) }
				: {}),
		});
		if (escalated) this.publish(existing);
	}

	private async createUnlessOpen(
		manager: EntityManager,
		opening: CaseOpening,
		now: Date
	): Promise<ChangedCase | null> {
		const created = {
			...opening,
			id: randomUUID(),
			status: SanctionsCaseStatus.PENDING_REVIEW,
		};
		const { affectedRows } = await manager
			.createQueryBuilder(SanctionsCase)
			.insert({
				...created,
				openedAt: now,
				reviewDueAt: this.reviewDue(opening.strength, now),
				decidedAt: null,
				decidedByUserId: null,
				decisionNote: null,
				licenceNumber: null,
				servicesStoppedAt: null,
				depositsDeniedTxHash: null,
				blockedPropertyMicroUsd: ZERO_MICRO_USD,
				blockedUnpostedMicroUsd: ZERO_MICRO_USD,
			})
			.onConflict()
			.ignore()
			.execute('run');
		return affectedRows > 0 ? created : null;
	}

	followMemberships(): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const open = await manager.find(
				SanctionsCase,
				{
					subjectType: { $in: [...PERSON_SUBJECT_TYPES] },
					status: { $in: [...OPEN_SANCTIONS_CASE_STATUSES] },
				},
				{
					orderBy: { openedAt: 'asc', id: 'asc' },
					lockMode: LockMode.PESSIMISTIC_WRITE,
				}
			);
			for (const cases of Map.groupBy(
				open,
				({ subjectType, subjectId }) => `${subjectType}:${subjectId}`
			).values()) {
				const [oldest] = cases;
				if (!oldest) continue;
				const person = await this.personOf(manager, oldest);
				if (person) await this.coverMemberships(manager, person, cases, oldest);
			}
		});
	}

	private async personOf(
		manager: EntityManager,
		{ subjectType, subjectId }: Pick<SanctionsCase, 'subjectType' | 'subjectId'>
	): Promise<CasePerson | null> {
		if (subjectType === SANCTIONS_REGION_REPEAT.SUBJECT_REFERENCE) {
			return { userId: subjectId, subject: null };
		}
		const subject = await manager.findOne(SanctionsSubject, { id: subjectId });
		if (!subject || subject.organizationId) return null;
		return { userId: subject.reference, subject };
	}

	private async coverMemberships(
		manager: EntityManager,
		{ userId, subject }: CasePerson,
		cases: readonly SanctionsCase[],
		oldest: SanctionsCase
	): Promise<void> {
		const covered = new Set(cases.map(({ organizationId }) => organizationId));
		const missing = (await ownedOrganizationIds(manager, userId)).filter(
			(organizationId) => !covered.has(organizationId)
		);
		const [first, ...others] = missing;
		if (!first) return;
		const unattached = cases.find(
			({ organizationId }) => organizationId === null
		);
		if (unattached) {
			unattached.organizationId = first;
			this.publish(unattached);
		}
		const listed = cases.reduce<SanctionsCaseSource[]>(
			(merged, found) => mergedSources(merged, found.sources),
			[]
		);
		const sources = subject
			? undecidedMatches(listed, subject.clearedMatches, subject)
			: listed;
		if (subject && sources.length === 0) return;
		for (const organizationId of unattached ? others : missing) {
			await this.open(manager, {
				organizationId,
				side: oldest.side,
				subjectType: oldest.subjectType,
				subjectId: oldest.subjectId,
				strength: cases.reduce(
					(strength, found) => strongerStrength(strength, found.strength),
					oldest.strength
				),
				sources,
			});
		}
	}

	async decide(
		caseId: string,
		input: CaseDecisionInput,
		userId: string
	): Promise<SanctionsCase> {
		return this.entityManager.fork().transactional(async (manager) => {
			const { found, subject, siblings } = await this.lockedFamily(
				manager,
				caseId
			);
			assertDecidable(found, input);
			const now = await databaseNow(manager);
			await this.settle(manager, found, input, userId, now);
			if (!DECISIONS_HELD_FOR_SUBJECT.has(input.decision)) return found;
			if (subject) {
				manager.assign(subject, {
					clearedMatches: withDecidedMatches(
						subject.clearedMatches,
						found.sources,
						subject
					),
					lastScreenedAt: null,
				});
			}
			const decided = siblings.filter(
				(sibling) =>
					decisionAllowed(input.decision, sibling.status) &&
					(!subject ||
						undecidedMatches(sibling.sources, subject.clearedMatches, subject)
							.length === 0)
			);
			for (const sibling of decided) {
				await this.settle(manager, sibling, input, userId, now);
			}
			return found;
		});
	}

	private async settle(
		manager: EntityManager,
		found: SanctionsCase,
		input: CaseDecisionInput,
		userId: string,
		now: Date
	): Promise<void> {
		manager.assign(found, {
			status: DECIDED_STATUS[input.decision],
			...(input.decision === SanctionsCaseDecision.CONFIRM
				? { strength: SanctionsCaseStrength.STRONG }
				: {}),
			decidedAt: now,
			decidedByUserId: userId,
			decisionNote: input.note,
			licenceNumber: input.licenceNumber ?? found.licenceNumber,
		});
		if (input.decision === SanctionsCaseDecision.CLEAR) {
			await manager.nativeDelete(SanctionsRejection, {
				caseId: found.id,
				reportId: null,
			});
		}
		await decideOpenAppeals(
			manager,
			found.id,
			input.decision === SanctionsCaseDecision.CONFIRM
				? SanctionsAppealDecision.REJECTED
				: SanctionsAppealDecision.UPHELD,
			userId
		);
		this.publish(found);
	}

	async markDelistingCandidates(
		manager: EntityManager,
		removed: readonly ListedEntry[]
	): Promise<SanctionsCase[]> {
		if (removed.length === 0) return [];
		const removedKeys = new Set(
			removed.map(({ source, entryId }) => `${source}:${entryId}`)
		);
		const confirmed = await manager.find(
			SanctionsCase,
			{ status: SanctionsCaseStatus.CONFIRMED },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const cited = confirmed.filter((found) =>
			found.sources.some(({ source, entryId }) =>
				removedKeys.has(`${source}:${entryId}`)
			)
		);
		const candidates: SanctionsCase[] = [];
		for (const candidate of cited) {
			if (await this.stillListed(manager, candidate.sources)) continue;
			candidate.status = SanctionsCaseStatus.DELISTING_CANDIDATE;
			this.publish(candidate);
			candidates.push(candidate);
		}
		return candidates;
	}

	private async stillListed(
		manager: EntityManager,
		sources: readonly ListedEntry[]
	): Promise<boolean> {
		const listed = await manager.count(SanctionedParty, {
			$or: sources.map(({ source, entryId }) => ({ source, entryId })),
		});
		return listed > 0;
	}

	private async lockedFamily(
		manager: EntityManager,
		caseId: string
	): Promise<CaseFamily> {
		const target = await manager.findOne(
			SanctionsCase,
			{ id: caseId },
			{ fields: ['subjectType', 'subjectId'], disableIdentityMap: true }
		);
		if (!target) throw caseNotFound();
		const { subjectType, subjectId } = target;
		const subject = SUBJECT_KINDS.has(subjectType)
			? await manager.findOne(
					SanctionsSubject,
					{ id: subjectId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				)
			: null;
		const shared =
			subject !== null ||
			subjectType === SANCTIONS_REGION_REPEAT.SUBJECT_REFERENCE;
		const family = await manager.find(
			SanctionsCase,
			shared
				? {
						subjectType,
						subjectId,
						$or: [
							{ id: caseId },
							{ status: { $in: [...OPEN_SANCTIONS_CASE_STATUSES] } },
						],
					}
				: { id: caseId },
			{ orderBy: { id: 'asc' }, lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const found = family.find(({ id }) => id === caseId);
		if (!found) throw caseNotFound();
		return {
			found,
			subject,
			siblings: family.filter(({ id }) => id !== caseId),
		};
	}

	private reviewDue(strength: SanctionsCaseStrength, openedAt: Date): Date {
		return reviewDueAt(
			strength,
			openedAt,
			this.config.get('sanctions.reviewHours')
		);
	}

	private publish(found: ChangedCase): void {
		this.events.publish(
			SanctionsEvents.CASE_CHANGED,
			new SanctionsCaseChangedEvent(
				found.id,
				found.organizationId,
				found.side,
				found.strength,
				found.status
			)
		);
	}
}
