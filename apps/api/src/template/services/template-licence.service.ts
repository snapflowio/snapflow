/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { TemplateLicence } from '@snapflow/schemas/template/schemas/template-licence.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateLicenceAcceptanceRequest } from '@snapflow/schemas/template/schemas/template-requests.schema';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { AuditService } from '../../audit/services/audit.service';
import { auditActorFromContext } from '../../audit/utils/audit-actor.util';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { TemplateLicenceAcceptance } from '../entities/template-licence-acceptance.entity';
import { TemplateVersion } from '../entities/template-version.entity';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';

type RequiredLicence = TemplateLicence & {
	acceptance: Extract<TemplateLicence['acceptance'], { required: true }>;
};

export interface TemplateLicenceDecision {
	readonly accepted: ReadonlySet<string>;
	readonly newlyAccepted: readonly RequiredLicence[];
}

export interface TemplateLicenceRecord {
	readonly organizationId: string;
	readonly deploymentId: string;
	readonly templateId: string;
	readonly versionKey: string;
	readonly licences: readonly RequiredLicence[];
	readonly authContext: OrganizationAuthContext;
	readonly requestIp: string | undefined;
}

function requiredLicences(
	manifest: Pick<TemplateManifest, 'licences'>
): RequiredLicence[] {
	return manifest.licences.filter(
		(licence): licence is RequiredLicence => licence.acceptance.required
	);
}

@Injectable()
export class TemplateLicenceService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly audit: AuditService
	) {}

	async acceptedRevisions(deploymentId: string): Promise<Map<string, string>> {
		const rows = await this.entityManager.find(
			TemplateLicenceAcceptance,
			{ deploymentId },
			{ orderBy: { acceptedAt: QueryOrder.ASC } }
		);
		return new Map(rows.map((row) => [row.licenceId, row.revision]));
	}

	decide(
		manifest: Pick<TemplateManifest, 'licences'>,
		requested: readonly TemplateLicenceAcceptanceRequest[] = [],
		previous: ReadonlyMap<string, string> = new Map()
	): TemplateLicenceDecision {
		const offered = new Map(
			requested.map(({ id, revision }) => [id, revision])
		);
		const accepted = new Set<string>();
		const newlyAccepted: RequiredLicence[] = [];
		for (const licence of requiredLicences(manifest)) {
			const { revision } = licence.acceptance;
			if (previous.get(licence.id) === revision) {
				accepted.add(licence.id);
				continue;
			}
			if (offered.get(licence.id) !== revision) {
				throw new TemplateUnprocessableException(
					TemplateErrorCode.LICENCE_NOT_ACCEPTED,
					`Accept the licence "${licence.name}" (${licence.id}@${revision}) to deploy this template. Read it at ${licence.url}.`
				);
			}
			accepted.add(licence.id);
			newlyAccepted.push(licence);
		}
		return { accepted, newlyAccepted };
	}

	record(manager: EntityManager, record: TemplateLicenceRecord): void {
		if (record.licences.length === 0) return;
		const { authContext } = record;
		for (const licence of record.licences) {
			manager.persist(
				manager.create(TemplateLicenceAcceptance, {
					organizationId: record.organizationId,
					deploymentId: record.deploymentId,
					templateId: record.templateId,
					version: manager.getReference(TemplateVersion, [
						record.templateId,
						record.versionKey,
					]),
					licenceId: licence.id,
					revision: licence.acceptance.revision,
					url: licence.url,
					acceptedByPrincipalType: authContext.principal.type,
					acceptedByPrincipalId: authContext.principal.id,
					requestIp: record.requestIp ?? null,
				})
			);
		}
		this.audit.stageCompletedLog(manager, {
			...auditActorFromContext(authContext),
			organizationId: record.organizationId,
			userId: authContext.userId,
			action: AuditAction.ACCEPT_LICENCE,
			targetType: AuditTarget.TEMPLATE_DEPLOYMENT,
			targetId: record.deploymentId,
			statusCode: HttpStatus.OK,
			ipAddress: record.requestIp,
			metadata: {
				templateId: record.templateId,
				versionKey: record.versionKey,
				licences: record.licences.map(
					(licence) => `${licence.id}@${licence.acceptance.revision}`
				),
			},
		});
	}
}
