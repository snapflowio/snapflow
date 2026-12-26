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
	"fmt"
	"log/slog"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
)

const (
	cleaningInterval      = 5 * time.Second
	cleaningRetryLimit    = 5 * time.Minute
	cleaningRetryGrowth   = 2
	uncleanedBytesLimit   = 256 << 20
	minimumCleanedPercent = 85
	percent               = 100
)

var errCardFault = errors.New("this GPU failed its check between rentals; shut the computer down, " +
	"cut its power and start it again to rent the GPU")

type cleaningRetry struct {
	due  time.Time
	wait time.Duration
}

func (a *Allocator) SuperviseCleaning(ctx context.Context, logger *slog.Logger, clean CleanFunc) {
	retries := make(map[string]cleaningRetry)
	ticker := time.NewTicker(cleaningInterval)
	defer ticker.Stop()
	for {
		if err := a.cleanUsedCards(ctx, logger, clean, retries); err != nil && ctx.Err() == nil {
			logger.WarnContext(ctx, "could not check which GPUs need cleaning", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (a *Allocator) cleanUsedCards(ctx context.Context, logger *slog.Logger, clean CleanFunc, retries map[string]cleaningRetry) error {
	if err := a.manager.forgetHostCards(); err != nil {
		return err
	}
	for {
		device, found, err := a.nextToClean(retries)
		if err != nil || !found {
			return err
		}
		address, started := device.PCIAddress, time.Now()
		cleanErr := a.manager.clean(ctx, device, clean)
		if ctx.Err() != nil {
			return context.Cause(ctx)
		}
		if cleanErr == nil {
			delete(retries, address)
			logger.InfoContext(ctx, "cleaned a GPU", "pci_address", address, "duration", time.Since(started))
			continue
		}
		if errors.Is(cleanErr, errCardFault) {
			delete(retries, address)
			logger.ErrorContext(ctx, "a GPU stays out of use until the computer restarts", "pci_address", address, "error", cleanErr)
			err = a.manager.quarantined.add(address, cleanErr)
		} else {
			wait := min(max(cleaningRetryGrowth*retries[address].wait, cleaningInterval), cleaningRetryLimit)
			retries[address] = cleaningRetry{due: time.Now().Add(wait), wait: wait}
			logger.WarnContext(ctx, "could not clean a GPU; trying again", "pci_address", address, "wait", wait, "error", cleanErr)
			err = a.manager.reportProblem(address, cleanErr)
		}
		if err != nil {
			return err
		}
	}
}

func (a *Allocator) nextToClean(retries map[string]cleaningRetry) (next microvm.GPU, found bool, err error) {
	a.assigning.Lock()
	defer a.assigning.Unlock()
	devices, err := Discover()
	if err != nil || len(devices) == 0 {
		return microvm.GPU{}, false, err
	}
	cards, err := a.Cards()
	if err != nil {
		return microvm.GPU{}, false, err
	}
	for _, card := range cards {
		if card.State == microvm.GPUCardFree && a.isWithheld(card) {
			a.manager.cleaned.Delete(card.ID)
		}
		if card.State != microvm.GPUCardCleaning || card.InstanceID != "" || time.Now().Before(retries[card.ID].due) {
			continue
		}
		index := slices.IndexFunc(devices, func(device microvm.GPU) bool { return device.PCIAddress == card.ID })
		if index >= 0 && !found {
			next, found = devices[index], true
		}
	}
	return next, found, nil
}

func (m Manager) reportProblem(address string, problem error) error {
	records, err := m.records.list()
	if err != nil {
		return err
	}
	record := records[address]
	record.Problem = problem.Error()
	return m.records.write(address, record)
}

func (m Manager) forgetHostCards() error {
	records, err := m.records.list()
	if err != nil {
		return err
	}
	for address := range records {
		driver, err := BoundDriver(address)
		if err != nil {
			return err
		}
		if driver == "" || driver == VFIODriver {
			continue
		}
		m.cleaned.Delete(address)
		if err := m.records.remove(address); err != nil {
			return err
		}
	}
	return nil
}

func (m Manager) clean(ctx context.Context, device microvm.GPU, clean CleanFunc) error {
	release, err := claimGroup(device)
	if err != nil {
		return err
	}
	if err := errors.Join(release(), takeOver(ctx, device)); err != nil {
		return err
	}
	if err := resetCard(device); err != nil {
		return err
	}
	report, err := clean(ctx, assignmentOf(device.PCIAddress))
	if err != nil {
		return err
	}
	bootID, err := currentBootID()
	if err != nil {
		return err
	}
	if err := m.checkReport(device.PCIAddress, bootID, report); err != nil {
		return err
	}
	if err := resetCard(device); err != nil {
		return err
	}
	if err := m.records.write(device.PCIAddress, cardRecord{Identity: report.GPUIdentity}); err != nil {
		return err
	}
	m.cleaned.Store(device.PCIAddress, struct{}{})
	return nil
}

func (m Manager) checkReport(address, bootID string, report fsmaintenance.GPUReport) error {
	records, err := m.records.list()
	if err != nil {
		return err
	}
	record, known := records[address], records[address].Identity
	sameCard := known.UUID == report.UUID
	switch {
	case report.UUID == "" || report.TotalBytes == 0:
		return errors.New("the cleaning program did not describe the GPU")
	case record.RentedBootID == bootID && !sameCard,
		record.RentedBootID != "" && sameCard && (known.VBIOS != report.VBIOS || known.InfoROM != report.InfoROM):
		return fmt.Errorf("%w: its identity or firmware changed during a rental", errCardFault)
	case report.DirtyWords > 0:
		return fmt.Errorf("%w: %d words of its memory still held data after it was cleared", errCardFault, report.DirtyWords)
	case report.CleanedBytes+uncleanedBytesLimit < report.FreeBytes,
		report.CleanedBytes*percent < report.TotalBytes*minimumCleanedPercent:
		return fmt.Errorf("%w: only %d of %d bytes of its memory could be cleared", errCardFault, report.CleanedBytes, report.TotalBytes)
	default:
		return nil
	}
}
