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
	"math/big"

	"github.com/snapflowio/contracts-go/escrowhash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

var errEscrowUnapproved = errors.New("the settlement document names another escrow than the one pinned on this machine")

func (service *Service) approveDomain(ctx context.Context, domain escrowhash.Domain) error {
	offered := escrowPin(domain)
	var pinned state.EscrowDomain
	firstPin := false
	err := service.store.UpdateEscrowDomain(ctx, func(current *state.EscrowDomainPin) (*state.EscrowDomainPin, error) {
		if current == nil {
			pinned, firstPin = offered, true
			return &state.EscrowDomainPin{Pinned: offered}, nil
		}
		pinned = current.Pinned
		next, changed := nextOffer(current.Pinned, current.Offered, offered)
		if !changed {
			return nil, nil
		}
		return &state.EscrowDomainPin{Pinned: current.Pinned, Offered: next}, nil
	})
	if err != nil {
		return err
	}
	if firstPin {
		service.log.InfoContext(ctx, "Pinned the escrow on this machine; another escrow needs `sudo snapflow escrow accept`",
			"chain_id", offered.ChainID, "escrow", offered.VerifyingContract.Hex())
	}
	if pinned != offered {
		return fmt.Errorf("%w: pinned escrow %s on chain %d, offered %s on chain %d; run `sudo snapflow escrow accept %d %s` only if Snapflow announced it",
			errEscrowUnapproved, pinned.VerifyingContract.Hex(), pinned.ChainID, offered.VerifyingContract.Hex(), offered.ChainID,
			offered.ChainID, offered.VerifyingContract.Hex())
	}
	return nil
}

func escrowPin(domain escrowhash.Domain) state.EscrowDomain {
	return state.EscrowDomain{ChainID: domain.ChainID.Int64(), VerifyingContract: domain.VerifyingContract}
}

func escrowDomainOf(pin state.EscrowDomain) escrowhash.Domain {
	return escrowhash.Domain{ChainID: big.NewInt(pin.ChainID), VerifyingContract: pin.VerifyingContract}
}
