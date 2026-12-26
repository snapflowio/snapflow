/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Inject,
	Injectable,
	NotFoundException,
	ServiceUnavailableException,
} from '@nestjs/common';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { csvDocument } from '@snapflow/schemas/common/utils/csv.util';
import type { PublicClient } from 'viem';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	SETTLEMENT_CHAINS,
	SETTLEMENT_PUBLIC_CLIENT,
} from '../../settlement/constants/settlement.constants';
import { SettlementChainCursor } from '../../settlement/entities/escrow/settlement-chain-cursor.entity';
import { chainTimestamp } from '../../settlement/utils/escrow/escrow-event-record.util';
import { configuredEscrow } from '../../settlement/utils/escrow/escrow-identity.util';
import { CONSUMPTION_TAX_COUNTRIES } from '../constants/billing-profile.constants';
import {
	BillingReceiptErrorCode,
	RECEIPT_DOCUMENT_CONTENT_TYPE,
	RECEIPT_FILENAME_PREFIX,
	ReceiptDocumentFormat,
} from '../constants/billing-receipt.constants';
import type {
	BillingReceiptDto,
	BillingReceiptSummaryDto,
} from '../dto/billing-receipt.dto';
import { BillingProfile } from '../entities/billing-profile.entity';
import { BillingReceipt } from '../entities/billing-receipt.entity';
import { confirmedVatIdEvidenceBefore } from '../queries/billing-profile.query';
import {
	lockReceiptIssuing,
	nextReceiptSequence,
	receiptMonthSettling,
} from '../queries/billing-receipt.query';
import {
	firstLedgerActivity,
	statementEscrowPayments,
} from '../queries/billing-statement.query';
import {
	receiptConsumptionTaxes,
	reverseChargedInPeriod,
} from '../queries/consumption-tax-report.query';
import { lastStorageCharges } from '../queries/storage-charge.query';
import { storedBytes } from '../queries/stored-bytes.query';
import { renderReceiptPdf } from '../templates/billing-receipt-document';
import type { BillingReceiptIssuer } from '../types/billing-receipt.types';
import {
	receiptContent,
	receiptCsvRows,
	receiptDto,
	receiptSummary,
} from '../utils/reporting/billing-receipt.util';
import { parseStatementMonth } from '../utils/reporting/billing-statement.util';
import { BillingProfileService } from './billing-profile.service';
import { BillingStatementService } from './billing-statement.service';

@Injectable()
export class BillingReceiptService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly statements: BillingStatementService,
		private readonly profiles: BillingProfileService,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	issuer(): BillingReceiptIssuer {
		const issuer = this.config.get('receipts.issuer');
		if (!issuer) {
			throw new ServiceUnavailableException({
				code: BillingReceiptErrorCode.NOT_CONFIGURED,
				message: 'Receipts are not set up on this deployment',
			});
		}
		return issuer;
	}

	async issue(
		organizationId: string,
		month: string
	): Promise<BillingReceiptDto> {
		this.issuer();
		const manager = this.entityManager.fork();
		const existing = await manager.findOne(BillingReceipt, {
			organizationId,
			month,
		});
		if (existing) return receiptDto(existing);
		await this.assertMonthIssuable(manager, organizationId, month);
		const profile = await manager.findOne(BillingProfile, { organizationId });
		if (!profile) {
			throw new ConflictException({
				code: BillingReceiptErrorCode.PROFILE_REQUIRED,
				message: 'Add billing details before issuing a receipt',
			});
		}
		const statement = await this.statements.get(organizationId, month);
		return this.entityManager.fork().transactional(async (transaction) => {
			await lockReceiptIssuing(transaction);
			const issued = await transaction.findOne(BillingReceipt, {
				organizationId,
				month,
			});
			if (issued) return receiptDto(issued);
			const payments = await statementEscrowPayments(
				transaction,
				organizationId,
				new Date(statement.periodStart),
				new Date(statement.periodEnd)
			);
			const period = [
				organizationId,
				new Date(statement.periodStart),
				new Date(statement.periodEnd),
			] as const;
			const reverseCharge = await reverseChargedInPeriod(
				transaction,
				...period,
				CONSUMPTION_TAX_COUNTRIES
			);
			const receipt = transaction.create(BillingReceipt, {
				organizationId,
				month,
				sequence: await nextReceiptSequence(transaction),
				issuedAt: await databaseNow(transaction),
				billTo: this.profiles.billTo(
					profile,
					reverseCharge,
					reverseCharge
						? await confirmedVatIdEvidenceBefore(
								transaction,
								organizationId,
								new Date(statement.periodEnd)
							)
						: null
				),
				content: receiptContent(
					statement,
					payments,
					this.network(),
					await receiptConsumptionTaxes(transaction, ...period)
				),
			});
			await transaction.flush();
			return receiptDto(receipt);
		});
	}

	async document(
		organizationId: string,
		receiptId: string,
		format: ReceiptDocumentFormat
	) {
		const issuer = this.issuer();
		const receipt = await this.get(organizationId, receiptId);
		return {
			body:
				format === ReceiptDocumentFormat.PDF
					? await renderReceiptPdf(receipt, issuer)
					: Buffer.from(
							csvDocument(receiptCsvRows(receipt), { byteOrderMark: true })
						),
			contentType: RECEIPT_DOCUMENT_CONTENT_TYPE[format],
			filename: `${RECEIPT_FILENAME_PREFIX}-${receipt.number}.${format}`,
		};
	}

	async list(organizationId: string): Promise<BillingReceiptSummaryDto[]> {
		const receipts = await this.entityManager
			.fork()
			.find(BillingReceipt, { organizationId }, { orderBy: { month: 'DESC' } });
		return receipts.map(receiptSummary);
	}

	async get(
		organizationId: string,
		receiptId: string
	): Promise<BillingReceiptDto> {
		const receipt = await this.entityManager
			.fork()
			.findOne(BillingReceipt, { id: receiptId, organizationId });
		if (!receipt) {
			throw new NotFoundException({
				code: BillingReceiptErrorCode.NOT_FOUND,
				message: `Receipt ${receiptId} was not found`,
			});
		}
		return receiptDto(receipt);
	}

	private async assertMonthIssuable(
		manager: EntityManager,
		organizationId: string,
		month: string
	): Promise<void> {
		const period = parseStatementMonth(month);
		if (!period || period.periodEnd > (await databaseNow(manager))) {
			throw new ConflictException({
				code: BillingReceiptErrorCode.MONTH_OPEN,
				message: 'Receipts are issued once the month has ended',
			});
		}
		const firstActivity = await firstLedgerActivity(manager, organizationId);
		if (firstActivity === null || period.periodEnd <= firstActivity) {
			throw new ConflictException({
				code: BillingReceiptErrorCode.MONTH_WITHOUT_ACTIVITY,
				message:
					'The organization had no billing activity by the end of this month, so it has no receipt',
			});
		}
		if (await this.monthSettling(manager, organizationId, period.periodEnd)) {
			throw new ConflictException({
				code: BillingReceiptErrorCode.MONTH_SETTLING,
				message:
					"The month's charges and payments are still being settled; try again shortly",
			});
		}
	}

	private async monthSettling(
		manager: EntityManager,
		organizationId: string,
		periodEnd: Date
	): Promise<boolean> {
		if (await receiptMonthSettling(manager, organizationId, periodEnd)) {
			return true;
		}
		if (!(await this.escrowIndexedThrough(manager, periodEnd))) return true;
		const [stored] = await storedBytes(manager, organizationId);
		if (!stored) return false;
		const last = (await lastStorageCharges(manager, organizationId)).get(
			organizationId
		);
		return (
			!last ||
			last.serviceHour.getTime() < periodEnd.getTime() - MILLISECONDS_PER_HOUR
		);
	}

	private async escrowIndexedThrough(
		manager: EntityManager,
		periodEnd: Date
	): Promise<boolean> {
		const cursor = await manager.findOne(
			SettlementChainCursor,
			configuredEscrow(this.config)
		);
		if (!cursor) return false;
		const block = await this.client.getBlock({
			blockNumber: BigInt(cursor.lastIndexedBlock),
		});
		return chainTimestamp(block.timestamp) >= periodEnd;
	}

	private network() {
		const chain = SETTLEMENT_CHAINS[this.config.get('settlement.chainId')];
		return {
			name: chain.name,
			explorerUrl: chain.blockExplorers?.default.url ?? null,
		};
	}
}
