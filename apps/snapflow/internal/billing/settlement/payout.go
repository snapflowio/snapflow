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
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/contracts-go/escrow"
	"github.com/snapflowio/contracts-go/escrowhash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

var (
	errNoPayoutWallet   = errors.New("no payout wallet is pinned on this machine and the organization has none")
	errPayoutUnapproved = errors.New("a payout change this machine did not approve is scheduled on-chain")
	errPayoutOffered    = errors.New("the organization's payout wallet differs from the one pinned on this machine")
	errPayoutNotPinned  = errors.New("the escrow does not pay the wallet pinned on this machine yet")
)

type payoutView struct {
	pinned      common.Address
	effective   common.Address
	registered  bool
	pending     common.Address
	effectiveAt uint64
	changing    bool
}

func viewPayout(pinned common.Address, pin escrow.PayoutPin, now uint64) payoutView {
	view := payoutView{pinned: pinned}
	view.effective, view.registered = escrowhash.EffectivePayout(pin, now)
	view.pending, view.effectiveAt, view.changing = escrowhash.PendingPayoutChange(pin, now)
	return view
}

func (view payoutView) unapproved() bool {
	return view.changing && view.pending != view.pinned
}

func (view payoutView) withdrawable() bool {
	return view.registered && view.effective == view.pinned && !view.unapproved()
}

func (view payoutView) reachesPinned() bool {
	if view.changing {
		return view.pending == view.pinned
	}
	return view.registered && view.effective == view.pinned
}

func (view payoutView) withdrawalError(local state.PayoutAddress) error {
	switch {
	case view.unapproved():
		return fmt.Errorf("%w: %s takes over from %s at %s unless the current payout wallet cancels it",
			errPayoutUnapproved, view.pending.Hex(), view.effective.Hex(), time.Unix(int64(view.effectiveAt), 0).UTC())
	case local.Offered != nil:
		return fmt.Errorf("%w: pinned %s, offered %s; run `sudo snapflow payout accept %s` only if you changed it",
			errPayoutOffered, local.Pinned.Hex(), local.Offered.Hex(), local.Offered.Hex())
	case !view.withdrawable():
		return fmt.Errorf("%w: it pays %s, this machine pins %s", errPayoutNotPinned, view.effective.Hex(), view.pinned.Hex())
	}
	return nil
}

func (service *Service) pinnedPayout(ctx context.Context, document *apiclient.MachineSettlementDocument) (*state.PayoutAddress, error) {
	if document.PayoutWalletAddress == nil {
		return state.LoadPayoutAddress(service.stateDirectory)
	}
	offered, err := decodePayout(*document.PayoutWalletAddress)
	if err != nil {
		return nil, err
	}
	var pinned *state.PayoutAddress
	firstPin := false
	err = state.UpdatePayoutAddress(service.stateDirectory, func(current *state.PayoutAddress) (*state.PayoutAddress, error) {
		if current == nil {
			pinned, firstPin = &state.PayoutAddress{Pinned: offered}, true
			return pinned, nil
		}
		pinned = current
		next, changed := nextOffer(current.Pinned, current.Offered, offered)
		if !changed {
			return nil, nil
		}
		pinned = &state.PayoutAddress{Pinned: current.Pinned, Offered: next}
		return pinned, nil
	})
	if err != nil {
		return nil, err
	}
	if firstPin {
		service.log.InfoContext(ctx, "Pinned the payout wallet on this machine; later changes need `sudo snapflow payout accept`",
			"payout", offered.Hex())
	}
	return pinned, nil
}

func (service *Service) documentPayout(
	ctx context.Context,
	document *apiclient.MachineSettlementDocument,
) (state.PayoutAddress, payoutView, error) {
	local, err := service.pinnedPayout(ctx, document)
	if err != nil {
		return state.PayoutAddress{}, payoutView{}, err
	}
	if local == nil {
		return state.PayoutAddress{}, payoutView{}, errNoPayoutWallet
	}
	pin, err := decodePayoutPin(document.Payout)
	if err != nil {
		return state.PayoutAddress{}, payoutView{}, err
	}
	return *local, viewPayout(local.Pinned, pin, uint64(service.chainNow().Unix())), nil
}

func (service *Service) approvedPayout(ctx context.Context, document *apiclient.MachineSettlementDocument) error {
	local, view, err := service.documentPayout(ctx, document)
	if err != nil {
		return err
	}
	return view.withdrawalError(local)
}

func (service *Service) maintainPayout(ctx context.Context) {
	document := service.settling.document
	if document == nil {
		return
	}
	local, view, err := service.documentPayout(ctx, document)
	if errors.Is(err, errNoPayoutWallet) {
		return
	}
	if err != nil {
		service.log.WarnContext(ctx, "Cannot check the on-chain payout", "error", err)
		return
	}
	service.alarmUnapproved(ctx, view)
	if service.trackProposal(ctx, local, view) {
		return
	}
	if document.PayoutWalletAddress == nil || local.Offered != nil || view.reachesPinned() {
		return
	}
	if err := service.registerPayout(ctx, document, local.Pinned); err != nil {
		service.log.WarnContext(ctx, "Failed to register the pinned payout wallet on-chain; retrying later",
			"payout", local.Pinned.Hex(), "error", err)
	}
}

func (view payoutView) vetoed(local state.PayoutAddress) bool {
	return local.Proposed != nil && *local.Proposed == local.Pinned &&
		view.registered && !view.changing && view.effective != local.Pinned
}

func (service *Service) trackProposal(ctx context.Context, local state.PayoutAddress, view payoutView) bool {
	next, vetoed := proposalState(local, view)
	if sameProposal(local, next) {
		return false
	}
	err := state.UpdatePayoutAddress(service.stateDirectory, func(current *state.PayoutAddress) (*state.PayoutAddress, error) {
		if current == nil || !sameProposal(*current, local) {
			return nil, nil
		}
		return &next, nil
	})
	if err != nil {
		service.log.WarnContext(ctx, "Failed to record the on-chain payout change", "error", err)
		return false
	}
	if vetoed {
		service.log.WarnContext(ctx, "The current payout wallet cancelled the change to the pinned wallet; "+
			"this machine keeps paying the current wallet until `sudo snapflow payout accept` proposes the change again",
			"current", view.effective.Hex(), "cancelled", local.Pinned.Hex())
	}
	return vetoed
}

func proposalState(local state.PayoutAddress, view payoutView) (state.PayoutAddress, bool) {
	switch {
	case view.vetoed(local):
		cancelled := local.Pinned
		return state.PayoutAddress{Pinned: view.effective, Offered: &cancelled}, true
	case view.changing && view.pending == local.Pinned:
		proposed := local.Pinned
		return state.PayoutAddress{Pinned: local.Pinned, Offered: local.Offered, Proposed: &proposed}, false
	case view.registered && view.effective == local.Pinned:
		return state.PayoutAddress{Pinned: local.Pinned, Offered: local.Offered}, false
	}
	return local, false
}

func sameProposal(left, right state.PayoutAddress) bool {
	return left.Pinned == right.Pinned && sameOffer(left.Offered, right.Offered) && sameOffer(left.Proposed, right.Proposed)
}

func (service *Service) alarmUnapproved(ctx context.Context, view payoutView) {
	if !view.unapproved() {
		service.settling.alarmed = common.Address{}
		return
	}
	if service.settling.alarmed == view.pending {
		return
	}
	service.settling.alarmed = view.pending
	service.log.ErrorContext(ctx, "ALARM: a payout change this machine did not approve is scheduled on-chain; "+
		"the current payout wallet must cancel it from the dashboard before it takes effect, and the host key should be rotated",
		"pending", view.pending.Hex(), "pinned", view.pinned.Hex(),
		"effective_at", time.Unix(int64(view.effectiveAt), 0).UTC())
}
