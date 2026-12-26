// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package gpu

import (
	"context"
	"errors"
	"time"

	"github.com/snapflowio/microvm-go"
)

const (
	cleaningWait         = 2 * time.Minute
	cleaningPollInterval = time.Second
)

const (
	unreadableLeaseReason = "the record of a rented GPU cannot be read, so it is unknown which GPU is in use; restart the host service"
	notOfferedReason      = "this GPU is not rented out"
)

type leasedCard struct {
	instanceID string
	state      microvm.GPUCardState
	screen     bool
}

func (a *Allocator) Cards() ([]microvm.GPUCard, error) {
	cards, err := a.manager.Cards()
	if err != nil || len(cards) == 0 {
		return cards, err
	}
	leased, complete, err := a.leasedCards()
	if err != nil {
		return nil, err
	}
	for index, card := range cards {
		held, found := leased[card.ID]
		switch {
		case card.State == microvm.GPUCardQuarantined:
		case found:
			cards[index].State, cards[index].InstanceID, cards[index].Reason = held.state, held.instanceID, ""
			cards[index].HolderTakesScreen = held.screen
		case !complete && card.State == microvm.GPUCardFree:
			cards[index].State, cards[index].Reason = microvm.GPUCardUnavailable, unreadableLeaseReason
		case card.State == microvm.GPUCardCleaning && a.isWithheld(card):
			untouched, err := a.manager.untouched(card.ID)
			if err != nil {
				return nil, err
			}
			if untouched {
				cards[index].State, cards[index].Reason = microvm.GPUCardUnavailable, notOfferedReason
			}
		}
	}
	return cards, nil
}

func (a *Allocator) leasedCards() (leased map[string]leasedCard, complete bool, err error) {
	leases, unreadable, err := readLeases(a.paths)
	if err != nil {
		return nil, false, err
	}
	listed, err := a.holders.GPUHolders()
	if err != nil {
		return nil, false, err
	}
	holders := make(map[string]Holder, len(listed.Readable))
	for _, holder := range listed.Readable {
		holders[holder.InstanceID] = holder
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	leased = make(map[string]leasedCard, len(leases))
	for _, lease := range leases {
		holder := holders[lease.InstanceID]
		held := leasedCard{instanceID: lease.InstanceID, state: microvm.GPUCardCleaning, screen: holder.ScreenGPU}
		_, unreadable := listed.Unreadable[lease.InstanceID]
		_, pending := a.pending[lease.InstanceID]
		if unreadable || pending || usesDevices(holder.State) {
			held.state = microvm.GPUCardRented
		}
		for _, assignment := range lease.Assignments {
			leased[normalizePCIAddress(assignment.PCIAddress)] = held
		}
	}
	return leased, len(unreadable) == 0, nil
}

func (a *Allocator) applyOfferings(withheld, lastChoice map[string]struct{}) error {
	cards, err := a.manager.Cards()
	if err != nil {
		return err
	}
	for _, card := range cards {
		switch a.offeringOf(card) {
		case microvm.GPUWithheld:
			withheld[card.ID] = struct{}{}
		case microvm.GPULastChoice:
			lastChoice[card.ID] = struct{}{}
		case microvm.GPUOffered:
		}
	}
	return nil
}

func (a *Allocator) offeringOf(card microvm.GPUCard) microvm.GPUOffering {
	a.mu.Lock()
	offering := a.offering
	a.mu.Unlock()
	return offering(card)
}

func (a *Allocator) isWithheld(card microvm.GPUCard) bool {
	a.mu.Lock()
	resuming := a.resuming > 0
	a.mu.Unlock()
	return !resuming && a.offeringOf(card) == microvm.GPUWithheld
}

func (a *Allocator) resume() (done func()) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.resuming++
	return func() {
		a.mu.Lock()
		defer a.mu.Unlock()
		a.resuming--
	}
}

func (a *Allocator) awaitCleanCards(ctx context.Context, request AssignRequest) error {
	ctx, cancel := context.WithTimeout(ctx, cleaningWait)
	defer cancel()
	ticker := time.NewTicker(cleaningPollInterval)
	defer ticker.Stop()
	for {
		cards, err := a.Cards()
		if err != nil {
			return err
		}
		if a.countCards(cards, microvm.GPUCardFree, false) >= request.Count || a.countCards(cards, microvm.GPUCardCleaning, request.Resumes) == 0 {
			return nil
		}
		select {
		case <-ctx.Done():
			if errors.Is(ctx.Err(), context.DeadlineExceeded) {
				return nil
			}
			return context.Cause(ctx)
		case <-ticker.C:
		}
	}
}

func (a *Allocator) countCards(cards []microvm.GPUCard, state microvm.GPUCardState, withheld bool) int64 {
	var count int64
	for _, card := range cards {
		if card.State == state && (withheld || a.offeringOf(card) != microvm.GPUWithheld) {
			count++
		}
	}
	return count
}

func usesDevices(state microvm.State) bool {
	switch state {
	case microvm.StateCreating,
		microvm.StateStarting,
		microvm.StateStarted,
		microvm.StatePaused,
		microvm.StateRestoring:
		return true
	default:
		return false
	}
}
