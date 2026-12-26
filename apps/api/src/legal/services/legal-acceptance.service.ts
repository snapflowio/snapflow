/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { LegalDocumentKind } from '@snapflow/legal';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { enqueueRealtimeOutboxEvent } from '../../notification/utils/realtime-outbox.util';
import {
	ACCEPTABLE_LEGAL_DOCUMENTS,
	AcceptableLegalAcceptanceKind,
	documentAcceptanceRequestKey,
	LegalAcceptanceEvents,
} from '../constants/legal-acceptance.constants';
import type {
	CreateLegalAcceptanceDto,
	LegalAcceptanceStateDto,
} from '../dto/legal-acceptance.dto';
import { LegalAcceptance } from '../entities/legal-acceptance.entity';
import { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';
import { LegalAcceptanceMethod } from '../enums/legal-acceptance-method.enum';
import { ImmediatePerformanceConfirmationEvent } from '../events/immediate-performance-confirmation.event';
import {
	type AcceptanceRecord,
	latestOrganizationAcceptance,
	latestUserAcceptance,
	type RecordedAcceptance,
	recordAcceptanceOnce,
} from '../queries/legal-acceptance.query';
import {
	assertAcceptedBySelf,
	coversVersion,
	legalAcceptanceOrganizationInvalid,
	legalVersionNotOffered,
} from '../utils/legal-version.util';
import { LegalDocumentService } from './legal-document.service';

export interface AcceptanceClient {
	readonly ipAddress: string | null;
	readonly userAgent: string | null;
}

export interface RecordedDeclaration {
	readonly userId: string;
	readonly organizationId: string | null;
	readonly kind: LegalAcceptanceKind;
	readonly document: LegalDocumentKind;
	readonly method: LegalAcceptanceMethod;
	readonly client: AcceptanceClient;
}

@Injectable()
export class LegalAcceptanceService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly documents: LegalDocumentService,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	async accept(
		context: OrganizationAuthContext,
		input: CreateLegalAcceptanceDto,
		client: AcceptanceClient
	): Promise<LegalAcceptance> {
		assertAcceptedBySelf(context.credential);
		const acceptable = ACCEPTABLE_LEGAL_DOCUMENTS[input.kind];
		const organizationId = await this.boundOrganization(context, input);
		const document = this.documents.offered(
			acceptable.document,
			input.version,
			new Date()
		);
		if (!document) throw legalVersionNotOffered(input.version);
		const manager = this.entityManager.fork();
		const method =
			acceptable.method ??
			((await latestUserAcceptance(manager, context.userId, input.kind))
				? LegalAcceptanceMethod.UPDATE_GATE
				: LegalAcceptanceMethod.FIRST_USE_GATE);
		const { version } = document.metadata;
		return manager.transactional(async (transaction) => {
			const { acceptance, created } = await recordAcceptanceOnce(
				transaction,
				documentAcceptanceRequestKey(
					input.kind,
					organizationId ?? context.userId,
					version
				),
				{
					userId: context.userId,
					organizationId,
					kind: input.kind,
					version,
					textSha256: document.sha256,
					ipAddress: client.ipAddress,
					userAgent: client.userAgent,
					method,
				}
			);
			if (
				created &&
				organizationId &&
				input.kind === LegalAcceptanceKind.IMMEDIATE_PERFORMANCE_REQUEST
			) {
				await enqueueRealtimeOutboxEvent(
					transaction,
					{
						topic: LegalAcceptanceEvents.CONFIRM_IMMEDIATE_PERFORMANCE,
						...new ImmediatePerformanceConfirmationEvent(
							acceptance.id,
							organizationId,
							context.email
						),
					},
					`${LegalAcceptanceEvents.CONFIRM_IMMEDIATE_PERFORMANCE}:${acceptance.id}`
				);
			}
			return acceptance;
		});
	}

	async record(
		declaration: RecordedDeclaration,
		manager: EntityManager = this.entityManager.fork()
	): Promise<LegalAcceptance> {
		const acceptance = manager.create(
			LegalAcceptance,
			this.declared(declaration)
		);
		await manager.flush();
		return acceptance;
	}

	recordOnce(
		declaration: RecordedDeclaration,
		requestKey: string,
		manager: EntityManager
	): Promise<RecordedAcceptance> {
		return recordAcceptanceOnce(
			manager,
			requestKey,
			this.declared(declaration)
		);
	}

	async ensureCurrent(
		userId: string,
		kind: AcceptableLegalAcceptanceKind,
		organizationId: string | null
	): Promise<boolean> {
		const document = this.documents.current(
			ACCEPTABLE_LEGAL_DOCUMENTS[kind].document,
			new Date()
		);
		const manager = this.entityManager.fork();
		const latest = organizationId
			? await latestOrganizationAcceptance(manager, organizationId, kind)
			: await latestUserAcceptance(manager, userId, kind);
		const { version } = document.metadata;
		if (coversVersion(latest?.version, version)) return false;
		const { created } = await recordAcceptanceOnce(
			manager,
			documentAcceptanceRequestKey(kind, organizationId ?? userId, version),
			{
				userId,
				organizationId,
				kind,
				version,
				textSha256: document.sha256,
				ipAddress: null,
				userAgent: null,
				method: LegalAcceptanceMethod.STAFF_RECORDED,
			}
		);
		return created;
	}

	states(context: OrganizationAuthContext): Promise<LegalAcceptanceStateDto[]> {
		const manager = this.entityManager.fork();
		const now = new Date();
		return Promise.all(
			Object.values(AcceptableLegalAcceptanceKind).map(async (kind) => {
				const acceptable = ACCEPTABLE_LEGAL_DOCUMENTS[kind];
				const latest = acceptable.organizationPermissions
					? await latestOrganizationAcceptance(
							manager,
							context.organizationId,
							kind
						)
					: await latestUserAcceptance(manager, context.userId, kind);
				return {
					kind,
					version: latest?.version ?? null,
					acceptedAt: latest?.acceptedAt.toISOString() ?? null,
					upToDate: coversVersion(
						latest?.version,
						this.documents.current(acceptable.document, now).metadata.version
					),
				};
			})
		);
	}

	private declared(declaration: RecordedDeclaration): AcceptanceRecord {
		const document = this.documents.current(declaration.document, new Date());
		return {
			userId: declaration.userId,
			organizationId: declaration.organizationId,
			kind: declaration.kind,
			version: document.metadata.version,
			textSha256: document.sha256,
			ipAddress: declaration.client.ipAddress,
			userAgent: declaration.client.userAgent,
			method: declaration.method,
		};
	}

	private async boundOrganization(
		context: OrganizationAuthContext,
		input: CreateLegalAcceptanceDto
	): Promise<string | null> {
		const { organizationPermissions } = ACCEPTABLE_LEGAL_DOCUMENTS[input.kind];
		if (!organizationPermissions) {
			if (input.organizationId !== undefined) {
				throw legalAcceptanceOrganizationInvalid(
					'This document binds the user alone; omit organizationId'
				);
			}
			return null;
		}
		if (input.organizationId !== context.organizationId) {
			throw legalAcceptanceOrganizationInvalid(
				'organizationId must be the active organization'
			);
		}
		if (
			!(await this.organizationAccess.grantsAllToContext(
				context,
				organizationPermissions
			))
		) {
			throw new AccessDeniedException();
		}
		return context.organizationId;
	}
}
