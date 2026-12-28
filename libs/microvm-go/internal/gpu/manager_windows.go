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

//go:build windows

package gpu

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
)

const (
	Connection          = microvm.GPUShared
	lostCardReason      = "Windows stopped sharing this GPU while a workload used it, for example after a driver crash or because it was turned off"
	driverChangedReason = "the NVIDIA driver was updated while a workload used this GPU"
)

const (
	screenCardRank = iota
	otherCardRank
	lastChoiceRank
)

var errDrewScreen = errors.New("a screen was connected to this GPU since the computer started")

type Manager struct {
	inventory map[string]microvm.GPU
	screens   cardMarks
}

func NewManager(inventory []microvm.GPU, paths datadir.Layout) Manager {
	indexed := make(map[string]microvm.GPU, len(inventory))
	for _, device := range inventory {
		indexed[normalizePCIAddress(device.PCIAddress)] = device
	}
	return Manager{inventory: indexed, screens: newCardMarks(paths.SystemGPUScreenDir())}
}

func (*Allocator) SuperviseCleaning(context.Context, *slog.Logger, CleanFunc) {}

func (m Manager) Cards() ([]microvm.GPUCard, error) {
	if len(m.inventory) == 0 {
		return nil, nil
	}
	adapters, err := m.adapters()
	if err != nil {
		return nil, err
	}
	screens, err := m.screenCards(adapters)
	if err != nil {
		return nil, err
	}
	cards := make([]microvm.GPUCard, 0, len(adapters))
	for _, address := range slices.Sorted(maps.Keys(adapters)) {
		adapter, device := adapters[address], m.inventory[address]
		card := microvm.GPUCard{
			ID: address, PCIDeviceID: adapter.PCIDeviceID, UUID: device.UUID, Name: device.Name, MemoryMiB: device.MemoryMiB,
			Connection: Connection, DrawsScreen: screens[address], State: microvm.GPUCardFree,
		}
		if err := adapter.CheckSharing(); err != nil {
			card.State, card.Reason = microvm.GPUCardUnavailable, err.Error()
		}
		cards = append(cards, card)
	}
	return cards, nil
}

func (m Manager) Assign(_ context.Context, request Request, excluded map[string]struct{}) ([]Assignment, error) {
	cards, err := m.Cards()
	if err != nil {
		return nil, err
	}
	adapters, err := m.adapters()
	if err != nil {
		return nil, err
	}
	planned := make([]Assignment, 0, request.Count)
	for _, card := range preferScreenCards(cards, request.LastChoice) {
		_, taken := excluded[card.ID]
		if taken || card.State != microvm.GPUCardFree || card.DrawsScreen && !request.Screen {
			continue
		}
		adapter := adapters[card.ID]
		planned = append(planned, Assignment{PCIAddress: card.ID, DevicePath: adapter.Interface, DriverFiles: adapter.DriverFiles})
		if int64(len(planned)) == request.Count {
			break
		}
	}
	if int64(len(planned)) < request.Count {
		return nil, fmt.Errorf("%w: requested %d, found %d", ErrInsufficientDevices, request.Count, len(planned))
	}
	return planned, request.Commit(planned)
}

func (Manager) untouched(string) (bool, error) { return false, nil }

func (m Manager) lost(assignment Assignment) (string, error) {
	listed, err := NvidiaAdapters()
	if err != nil {
		return "", fmt.Errorf("list the GPUs of this computer: %w", err)
	}
	index := slices.IndexFunc(listed, func(adapter Adapter) bool {
		return adapter.PCIAddress == normalizePCIAddress(assignment.PCIAddress)
	})
	if index < 0 {
		return lostCardReason, nil
	}
	adapter := listed[index]
	switch {
	case adapter.fault != nil:
		return "", adapter.fault
	case adapter.Interface != assignment.DevicePath:
		return lostCardReason, nil
	case adapter.DriverFiles != assignment.DriverFiles:
		return driverChangedReason, nil
	default:
		return "", nil
	}
}

func (m Manager) adapters() (map[string]Adapter, error) {
	listed, err := NvidiaAdapters()
	if err != nil {
		return nil, fmt.Errorf("list the GPUs of this computer: %w", err)
	}
	adapters := make(map[string]Adapter, len(listed))
	for _, adapter := range listed {
		if _, known := m.inventory[adapter.PCIAddress]; known {
			adapters[adapter.PCIAddress] = adapter
		}
	}
	return adapters, nil
}

func (m Manager) screenCards(adapters map[string]Adapter) (map[string]bool, error) {
	drewScreen, err := m.screens.list()
	if err != nil {
		return nil, err
	}
	screens := make(map[string]bool, len(adapters))
	for address, adapter := range adapters {
		_, marked := drewScreen[address]
		screens[address] = marked || adapter.DrawsScreen()
		if marked || adapter.screens == 0 {
			continue
		}
		if err := m.screens.add(address, errDrewScreen); err != nil {
			return nil, err
		}
	}
	return screens, nil
}

func preferScreenCards(cards []microvm.GPUCard, lastChoice map[string]struct{}) []microvm.GPUCard {
	return slices.SortedStableFunc(slices.Values(cards), func(left, right microvm.GPUCard) int {
		return cmp.Compare(choiceRank(left, lastChoice), choiceRank(right, lastChoice))
	})
}

func choiceRank(card microvm.GPUCard, lastChoice map[string]struct{}) int {
	if _, last := lastChoice[card.ID]; last {
		return lastChoiceRank
	}
	if card.DrawsScreen {
		return screenCardRank
	}
	return otherCardRank
}
