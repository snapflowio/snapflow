/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import { EscrowSigner } from '../../entities/delegated-signer/escrow-signer.entity';
import { requiredProjectionSigner } from '../../queries/escrow/escrow-projection-records.query';
import type {
	EscrowLogOf,
	EscrowProjectionContext,
	ProjectedSettlementEvent,
} from '../../types/escrow.types';
import { chainTimestamp } from './escrow-event-record.util';
import { projected } from './escrow-projection.util';
import {
	grantedSignerBudget,
	loweringScheduledSignerBudget,
	raisedSignerBudget,
} from './signer-budget.util';

export async function projectSignerAuthorized(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'SignerAuthorized'>
): Promise<ProjectedSettlementEvent> {
	const { customer, signer } = log.args;
	context.manager.create(EscrowSigner, {
		...context.escrow,
		signerAddress: signer,
		customerAddress: customer,
		...grantedSignerBudget(log.args.hourlyCap, await context.unfrozenAt()),
		expiresAt: chainTimestamp(log.args.expiry),
		spendCap: log.args.spendCap.toString(),
		spent: ZERO_MICRO_USD,
		thawEndsAt: null,
		revokedAt: null,
	});
	await context.manager.flush();
	return projected({ customerAddress: customer });
}

export async function projectSignerLimitRaised(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'SignerLimitRaised'>
): Promise<ProjectedSettlementEvent> {
	const { customer, signer, hourlyCap, spendCap, expiry } = log.args;
	const grant = await requiredProjectionSigner(context, signer);
	context.manager.assign(grant, {
		...raisedSignerBudget(grant, hourlyCap, await context.unfrozenAt()),
		spendCap: spendCap.toString(),
		expiresAt: chainTimestamp(expiry),
	});
	return projected({ customerAddress: customer });
}

export async function projectSignerLimitLowerScheduled(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'SignerLimitLowerScheduled'>
): Promise<ProjectedSettlementEvent> {
	const { customer, signer, hourlyCap, effectiveAt } = log.args;
	const grant = await requiredProjectionSigner(context, signer);
	context.manager.assign(
		grant,
		loweringScheduledSignerBudget(
			grant,
			hourlyCap,
			effectiveAt,
			await context.unfrozenAt()
		)
	);
	return projected({ customerAddress: customer });
}

export async function projectSignerThawed(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'SignerThawed'>
): Promise<ProjectedSettlementEvent> {
	const grant = await requiredProjectionSigner(context, log.args.signer);
	grant.thawEndsAt = chainTimestamp(log.args.thawEnd);
	return projected({ customerAddress: log.args.customer });
}

export async function projectSignerRevoked(
	context: EscrowProjectionContext,
	log: EscrowLogOf<'SignerRevoked'>
): Promise<ProjectedSettlementEvent> {
	const grant = await requiredProjectionSigner(context, log.args.signer);
	grant.revokedAt = context.blockTimestamp;
	return projected({ customerAddress: log.args.customer });
}
