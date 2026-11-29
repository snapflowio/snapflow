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

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

var errPayoutUnapproved = errors.New("the payout wallet differs from the one pinned on this machine")

func (service *Service) approvedPayout(ctx context.Context, document *apiclient.MachineSettlementDocument) (common.Address, error) {
	if document.PayoutAddress == nil {
		return common.Address{}, errNoPayoutWallet
	}
	offered, err := decodePayout(*document.PayoutAddress)
	if err != nil {
		return common.Address{}, err
	}
	pinned, err := state.LoadPayoutAddress(service.stateDirectory)
	if err != nil {
		return common.Address{}, err
	}
	if pinned == nil {
		if err := state.SavePayoutAddress(service.stateDirectory, state.PayoutAddress{Pinned: offered}); err != nil {
			return common.Address{}, err
		}
		service.log.InfoContext(ctx, "Pinned the payout wallet on this machine; later changes need `sudo snapflow payout accept`",
			"payout", offered.Hex())
		return offered, nil
	}
	if err := service.recordOffer(*pinned, offered); err != nil {
		return common.Address{}, err
	}
	if pinned.Pinned != offered {
		return common.Address{}, fmt.Errorf("%w: pinned %s, offered %s; run `sudo snapflow payout accept %s` only if you changed it",
			errPayoutUnapproved, pinned.Pinned.Hex(), offered.Hex(), offered.Hex())
	}
	return offered, nil
}

func (service *Service) recordOffer(current state.PayoutAddress, offered common.Address) error {
	next := state.PayoutAddress{Pinned: current.Pinned}
	if current.Pinned != offered {
		next.Offered = &offered
	}
	if sameOffer(current.Offered, next.Offered) {
		return nil
	}
	return state.SavePayoutAddress(service.stateDirectory, next)
}

func sameOffer(left, right *common.Address) bool {
	if left == nil || right == nil {
		return left == right
	}
	return *left == *right
}
