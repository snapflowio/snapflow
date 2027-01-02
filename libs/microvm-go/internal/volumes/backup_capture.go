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

package volumes

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/volumes/backup"
)

const (
	measureWorkers = 1

	captureHeadroomBytes = 512 * units.MiB
)

func (m *Manager) captureVolumes(ctx context.Context, owner string, work []*backup.Work, capture func() error) (*admission.Reservation, error) {
	for _, item := range work {
		neededBytes, err := m.measureCapture(ctx, item)
		if err != nil {
			return nil, fmt.Errorf("measure volume %s changes: %w", item.VolumeID, err)
		}
		item.ScratchLimitBytes = min(item.VolumeSizeBytes, neededBytes+captureHeadroomBytes)
	}
	reservation, err := m.captureReserved(ctx, owner, work, capture)
	if !errors.Is(err, backup.ErrScratchExceeded) {
		return reservation, err
	}
	m.logger.InfoContext(ctx, "volume changed faster than its backup measured; capturing with space for the whole volume", "reservation", owner)
	for _, item := range work {
		item.ScratchLimitBytes = item.VolumeSizeBytes
	}
	return m.captureReserved(ctx, owner, work, capture)
}

func (m *Manager) measureCapture(ctx context.Context, item *backup.Work) (neededBytes int64, returnErr error) {
	live, err := os.Open(m.paths.VolumeData(item.VolumeID))
	if err != nil {
		return 0, fmt.Errorf("open volume data: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(live, "volume data"))
	}()
	if m.cloneAvailable {
		return dataBytes(live, item.VolumeSizeBytes)
	}
	changes, err := backup.ChangeScan{
		Base: item.BaseEntries, Workers: measureWorkers, LimitBytes: item.VolumeSizeBytes, Keep: backup.DiscardBlock,
	}.Run(ctx, live, item.VolumeSizeBytes)
	return changes.ChangedBytes, err
}

func dataBytes(file *os.File, sizeBytes int64) (int64, error) {
	indexes, err := backup.DataBlockIndexes(file, sizeBytes)
	return int64(len(indexes)) * backup.BlockSize, err
}

func (m *Manager) captureReserved(ctx context.Context, owner string, work []*backup.Work, capture func() error) (*admission.Reservation, error) {
	var scratchBytes int64
	for _, item := range work {
		scratchBytes += item.ScratchLimitBytes
	}
	reservation, err := m.reserveDisk(ctx, owner, admission.Footprint(0, 0, admission.DiskGiB(scratchBytes), 0))
	if err != nil {
		return nil, fmt.Errorf("reserve volume backup scratch space: %w", err)
	}
	if err := capture(); err != nil {
		err = errors.Join(err, removeCaptures(work))
		reservation.Finish()
		return nil, err
	}
	return reservation, nil
}

func removeCaptures(work []*backup.Work) error {
	var removeErrors []error
	for _, item := range work {
		removeErrors = append(removeErrors, fileio.Remove(item.SourcePath, "volume backup capture"))
	}
	return errors.Join(removeErrors...)
}

func (m *Manager) capture(ctx context.Context, item *backup.Work) error {
	if m.cloneAvailable {
		return m.captureClone(ctx, item)
	}
	return m.captureChanges(ctx, item)
}

func (m *Manager) captureClone(ctx context.Context, item *backup.Work) (returnErr error) {
	if err := m.store.Snapshot(ctx, item.VolumeID, item.SourcePath); err != nil {
		return err
	}
	clone, err := os.Open(item.SourcePath)
	if err != nil {
		return fmt.Errorf("open volume clone: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(clone, "volume clone"))
	}()
	clonedBytes, err := dataBytes(clone, item.VolumeSizeBytes)
	if err != nil {
		return err
	}
	if clonedBytes > item.ScratchLimitBytes {
		return backup.ErrScratchExceeded
	}
	return nil
}

func (m *Manager) captureChanges(ctx context.Context, item *backup.Work) (returnErr error) {
	live, err := os.Open(m.paths.VolumeData(item.VolumeID))
	if err != nil {
		return fmt.Errorf("open volume data: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(live, "volume data"))
	}()
	scratch, err := os.OpenFile(item.SourcePath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, fileio.PrivateFile)
	if err != nil {
		return fmt.Errorf("create volume capture: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(scratch, "volume capture"))
	}()
	if err := fileio.MarkSparse(scratch); err != nil {
		return fmt.Errorf("mark volume capture sparse: %w", err)
	}
	if err := scratch.Truncate(item.VolumeSizeBytes); err != nil {
		return fmt.Errorf("size volume capture: %w", err)
	}
	changes, err := backup.ChangeScan{
		Base: item.BaseEntries, Workers: backup.CaptureWorkers(), LimitBytes: item.ScratchLimitBytes,
		Keep: func(index int64, block []byte) error {
			if _, err := scratch.WriteAt(block, index*backup.BlockSize); err != nil {
				return fmt.Errorf("capture volume block %d: %w", index, err)
			}
			return nil
		},
	}.Run(ctx, live, item.VolumeSizeBytes)
	item.Changes = &changes
	return err
}
