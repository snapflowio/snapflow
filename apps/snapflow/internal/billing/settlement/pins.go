// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/common-go/pkg/elevation"
	"github.com/snapflowio/contracts-go/payoutshash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

var errPayoutsUnapproved = errors.New("the settlement document names another payouts contract than the one pinned on this machine")

func (service *Service) approveDomain(ctx context.Context, domain payoutshash.Domain) error {
	offered := payoutsPin(domain)
	var pinned state.PayoutsDomain
	firstPin := false
	err := service.store.UpdatePayoutsDomain(ctx, func(current *state.PayoutsDomainPin) (*state.PayoutsDomainPin, error) {
		if current == nil {
			pinned, firstPin = offered, true
			return &state.PayoutsDomainPin{Pinned: offered}, nil
		}
		pinned = current.Pinned
		next, changed := nextOffer(current.Pinned, current.Offered, offered)
		if !changed {
			return nil, nil
		}
		return &state.PayoutsDomainPin{Pinned: current.Pinned, Offered: next}, nil
	})
	if err != nil {
		return err
	}
	if firstPin {
		service.log.InfoContext(ctx, "Pinned the payouts contract on this machine; another one needs `"+elevation.CommandPrefix+"snapflow payout contract`",
			"chain_id", offered.ChainID, "payouts", offered.VerifyingContract.Hex())
	}
	if pinned != offered {
		return fmt.Errorf("%w: pinned %s on chain %d, offered %s on chain %d; run `"+elevation.CommandPrefix+"snapflow payout contract %d %s` only if Snapflow announced it",
			errPayoutsUnapproved, pinned.VerifyingContract.Hex(), pinned.ChainID, offered.VerifyingContract.Hex(), offered.ChainID,
			offered.ChainID, offered.VerifyingContract.Hex())
	}
	return nil
}

func payoutsPin(domain payoutshash.Domain) state.PayoutsDomain {
	return state.PayoutsDomain{ChainID: domain.ChainID.Int64(), VerifyingContract: domain.VerifyingContract}
}

func nextOffer[T comparable](pinned T, stored *T, offered T) (*T, bool) {
	var next *T
	if pinned != offered {
		next = &offered
	}
	return next, !sameOffer(stored, next)
}

func sameOffer[T comparable](left, right *T) bool {
	if left == nil || right == nil {
		return left == right
	}
	return *left == *right
}
