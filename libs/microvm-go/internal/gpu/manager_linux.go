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
	"cmp"
	"context"
	"fmt"
	"slices"
	"strings"
	"sync"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
)

const (
	Connection            = microvm.GPUDedicated
	unidentifiedCard      = "NVIDIA GPU"
	noIOMMUReason         = "the IOMMU is off, so this GPU cannot be handed to a workload; turn on VT-d or AMD-Vi in the firmware"
	hostDriverReason      = "this computer uses the GPU itself through the driver %s; turn on Rent my GPU, then restart the computer to rent it"
	foreignEndpointReason = "this GPU shares its IOMMU group with %s; move it to another slot"
	unansweredReason      = "the GPU stopped answering while a workload used it"
)

type cardRecord struct {
	RentedBootID string                    `json:"rentedBootId,omitempty"`
	Identity     fsmaintenance.GPUIdentity `json:"identity"`
	Problem      string                    `json:"problem,omitempty"`
}

type Manager struct {
	quarantined cardMarks
	records     *cardFiles[cardRecord]
	cleaned     *sync.Map
}

func NewManager(_ []microvm.GPU, paths datadir.Layout) Manager {
	return Manager{
		quarantined: newCardMarks(paths.SystemGPUQuarantineDir()),
		records:     &cardFiles[cardRecord]{directory: paths.SystemGPUCardsDir()},
		cleaned:     &sync.Map{},
	}
}

func (m Manager) Cards() ([]microvm.GPUCard, error) {
	devices, err := Discover()
	if err != nil || len(devices) == 0 {
		return nil, err
	}
	quarantined, err := m.quarantined.list()
	if err != nil {
		return nil, err
	}
	records, err := m.records.list()
	if err != nil {
		return nil, err
	}
	cards := make([]microvm.GPUCard, 0, len(devices))
	for _, device := range devices {
		record := records[device.PCIAddress]
		card := microvm.GPUCard{
			ID: device.PCIAddress, PCIDeviceID: device.PCIDeviceID, UUID: record.Identity.UUID,
			Name: cmp.Or(record.Identity.Name, unidentifiedCard), MemoryMiB: record.Identity.MemoryMiB,
			Connection: Connection, State: microvm.GPUCardFree,
		}
		unavailable, err := unavailableReason(device)
		if err != nil {
			return nil, err
		}
		_, isClean := m.cleaned.Load(device.PCIAddress)
		mark, isQuarantined := quarantined[device.PCIAddress]
		switch {
		case isQuarantined:
			card.State, card.Reason = microvm.GPUCardQuarantined, mark.Reason
		case unavailable != "":
			card.State, card.Reason = microvm.GPUCardUnavailable, unavailable
		case !isClean:
			card.State, card.Reason = microvm.GPUCardCleaning, record.Problem
		}
		cards = append(cards, card)
	}
	return cards, nil
}

func unavailableReason(device microvm.GPU) (string, error) {
	if device.IOMMUGroup == NoIOMMUGroup {
		return noIOMMUReason, nil
	}
	foreign, err := ForeignEndpoints(device)
	if err != nil {
		return "", err
	}
	if len(foreign) > 0 {
		return fmt.Sprintf(foreignEndpointReason, strings.Join(foreign, ", ")), nil
	}
	driver, err := BoundDriver(device.PCIAddress)
	if err != nil {
		return "", err
	}
	if driver != "" && driver != VFIODriver {
		return fmt.Sprintf(hostDriverReason, driver), nil
	}
	_, reason, err := resetOf(device)
	return reason, err
}

func (m Manager) Assign(_ context.Context, request Request, excluded map[string]struct{}) ([]Assignment, error) {
	cards, err := m.Cards()
	if err != nil {
		return nil, err
	}
	cards = slices.DeleteFunc(cards, func(card microvm.GPUCard) bool {
		_, taken := excluded[card.ID]
		return taken || card.State != microvm.GPUCardFree
	})
	if int64(len(cards)) < request.Count {
		return nil, fmt.Errorf("%w: requested %d, found %d", ErrInsufficientDevices, request.Count, len(cards))
	}
	records, err := m.records.list()
	if err != nil {
		return nil, err
	}
	bootID, err := currentBootID()
	if err != nil {
		return nil, err
	}
	planned := make([]Assignment, 0, request.Count)
	for _, card := range cards[:request.Count] {
		m.cleaned.Delete(card.ID)
		if err := m.records.write(card.ID, cardRecord{RentedBootID: bootID, Identity: records[card.ID].Identity}); err != nil {
			return nil, err
		}
		planned = append(planned, assignmentOf(card.ID))
	}
	return planned, request.Commit(planned)
}

func (m Manager) untouched(address string) (bool, error) {
	records, err := m.records.list()
	return records[address].RentedBootID == "", err
}

func assignmentOf(address string) Assignment {
	return Assignment{PCIAddress: address, DevicePath: devicePath(address)}
}

func (Manager) lost(assignment Assignment) (string, error) {
	answered, err := answers(assignment.PCIAddress)
	if err != nil || answered {
		return "", err
	}
	return unansweredReason, nil
}
