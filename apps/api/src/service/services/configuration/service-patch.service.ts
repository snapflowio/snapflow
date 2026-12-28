/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { SERVICE_PATCH_LIMITS } from '@snapflow/schemas/service/constants/service-patch.constants';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { ServicePatchType } from '@snapflow/schemas/service/enums/service-patch-type.enum';
import type {
	CreateServicePatchDto,
	UpdateServicePatchDto,
} from '../../dto/service-patch.dto';
import type { Service } from '../../entities/service.entity';
import { ServicePatch } from '../../entities/service-patch.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { OpenedServicePatch } from '../../types/service-patch.types';
import type { TextRenaming } from '../../utils/naming/app-name-renaming.util';
import { ServiceService } from '../service.service';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from './service-secret-cipher.service';

const LINE_BREAK = '\n';

@Injectable()
export class ServicePatchService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly cipher: ServiceSecretCipher
	) {}

	listForService(
		organizationId: string,
		serviceId: string
	): Promise<OpenedServicePatch[]> {
		return this.list(this.entityManager, organizationId, serviceId);
	}

	async enabledForService(
		organizationId: string,
		serviceId: string
	): Promise<OpenedServicePatch[]> {
		const patches = await this.listForService(organizationId, serviceId);
		return patches.filter(({ enabled }) => enabled);
	}

	async findByPath(
		organizationId: string,
		serviceId: string,
		filePath: string
	): Promise<OpenedServicePatch | null> {
		const patch = await this.entityManager.findOne(ServicePatch, {
			organizationId,
			serviceId,
			filePath,
		});
		return patch && this.opened(patch);
	}

	create(
		organizationId: string,
		serviceId: string,
		input: CreateServicePatchDto
	): Promise<OpenedServicePatch> {
		return this.entityManager.transactional(async (manager) => {
			const patches = await this.lock(manager, organizationId, serviceId);
			assertPathFree(patches, input.filePath);
			return this.insert(
				manager,
				{ organizationId, serviceId },
				patches,
				input
			);
		});
	}

	update(
		organizationId: string,
		patchId: string,
		{ expectedContent, ...input }: UpdateServicePatchDto
	): Promise<OpenedServicePatch> {
		return this.entityManager.transactional(async (manager) => {
			const { serviceId } = await this.require(
				manager,
				organizationId,
				patchId
			);
			const patches = await this.lock(manager, organizationId, serviceId);
			const current = patches.find(({ id }) => id === patchId);
			if (!current) throw SERVICE_ERRORS.patchNotFound();
			if (
				expectedContent !== undefined &&
				expectedContent !== this.content(current)
			) {
				throw SERVICE_ERRORS.patchContentChanged();
			}
			if (input.filePath !== undefined) {
				assertPathFree(
					patches.filter(({ id }) => id !== patchId),
					input.filePath
				);
			}
			return this.change(manager, current, patches, input);
		});
	}

	async copy(
		manager: EntityManager,
		source: Service,
		copy: Service,
		rename: TextRenaming
	): Promise<void> {
		const { organizationId } = copy;
		const patches = await this.list(manager, source.organizationId, source.id);
		for (const { type, filePath, content, enabled, createdAt } of patches) {
			const id = randomUUID();
			manager.create(ServicePatch, {
				id,
				organizationId,
				serviceId: copy.id,
				type,
				filePath,
				enabled,
				encryptedContent: this.sealed({ id, organizationId }, rename(content)),
				createdAt,
			});
		}
	}

	remove(organizationId: string, patchId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const patch = await this.require(manager, organizationId, patchId);
			await manager.remove(patch).flush();
		});
	}

	private async insert(
		manager: EntityManager,
		owner: Pick<ServicePatch, 'organizationId' | 'serviceId'>,
		patches: readonly ServicePatch[],
		{ type, filePath, content }: CreateServicePatchDto
	): Promise<OpenedServicePatch> {
		if (patches.length >= SERVICE_PATCH_LIMITS.MAXIMUM_PATCHES_PER_SERVICE) {
			throw SERVICE_ERRORS.tooManyPatches();
		}
		const id = randomUUID();
		const saved = patchContent(type, content ?? '');
		this.assertFits(patches, saved);
		const patch = manager.create(ServicePatch, {
			id,
			...owner,
			type,
			filePath,
			encryptedContent: this.sealed({ ...owner, id }, saved),
		});
		await manager.flush();
		return this.opened(patch);
	}

	private async change(
		manager: EntityManager,
		patch: ServicePatch,
		patches: readonly ServicePatch[],
		input: Omit<UpdateServicePatchDto, 'expectedContent'>
	): Promise<OpenedServicePatch> {
		const type = input.type ?? patch.type;
		const current = this.content(patch);
		const content = patchContent(type, input.content ?? current);
		if (content !== current) {
			this.assertFits(
				patches.filter(({ id }) => id !== patch.id),
				content
			);
			patch.encryptedContent = this.sealed(patch, content);
		}
		patch.type = type;
		patch.filePath = input.filePath ?? patch.filePath;
		patch.enabled = input.enabled ?? patch.enabled;
		await manager.flush();
		return this.opened(patch);
	}

	private async lock(
		manager: EntityManager,
		organizationId: string,
		serviceId: string
	): Promise<ServicePatch[]> {
		const service = await this.services.require(
			manager,
			organizationId,
			serviceId,
			LockMode.PESSIMISTIC_WRITE
		);
		if (service.kind === ServiceKind.DATABASE) {
			throw SERVICE_ERRORS.patchesUnsupported();
		}
		return this.find(manager, organizationId, service.id);
	}

	private find(
		manager: EntityManager,
		organizationId: string,
		serviceId: string
	): Promise<ServicePatch[]> {
		return manager.find(
			ServicePatch,
			{ organizationId, serviceId },
			{ orderBy: { filePath: QueryOrder.ASC }, refresh: true }
		);
	}

	private async list(
		manager: EntityManager,
		organizationId: string,
		serviceId: string
	): Promise<OpenedServicePatch[]> {
		const patches = await this.find(manager, organizationId, serviceId);
		return patches.map((patch) => this.opened(patch));
	}

	private opened({
		encryptedContent,
		...patch
	}: ServicePatch): OpenedServicePatch {
		return { ...patch, content: this.content({ ...patch, encryptedContent }) };
	}

	private content(
		patch: Pick<ServicePatch, 'id' | 'organizationId' | 'encryptedContent'>
	): string {
		return this.cipher.open(
			patch,
			ServiceSecretField.PATCH_CONTENT,
			patch.encryptedContent
		);
	}

	private sealed(
		patch: Pick<ServicePatch, 'id' | 'organizationId'>,
		content: string
	): string | null {
		return this.cipher.seal(patch, ServiceSecretField.PATCH_CONTENT, content);
	}

	private assertFits(patches: readonly ServicePatch[], content: string): void {
		const bytes = patches.reduce(
			(total, patch) => total + Buffer.byteLength(this.content(patch)),
			Buffer.byteLength(content)
		);
		if (bytes > SERVICE_PATCH_LIMITS.MAXIMUM_PATCHES_BYTES) {
			throw SERVICE_ERRORS.patchesTooLarge();
		}
	}

	private async require(
		manager: EntityManager,
		organizationId: string,
		patchId: string
	): Promise<ServicePatch> {
		const patch = await manager.findOne(ServicePatch, {
			id: patchId,
			organizationId,
		});
		if (!patch) throw SERVICE_ERRORS.patchNotFound();
		return patch;
	}
}

function patchContent(type: ServicePatchType, content: string): string {
	if (type === ServicePatchType.DELETE) return '';
	return content === '' || content.endsWith(LINE_BREAK)
		? content
		: `${content}${LINE_BREAK}`;
}

function assertPathFree(
	patches: readonly ServicePatch[],
	filePath: string
): void {
	if (patches.some((patch) => patch.filePath === filePath)) {
		throw SERVICE_ERRORS.patchPathTaken(filePath);
	}
}
