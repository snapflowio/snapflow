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

package engine

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
)

type Disk struct {
	engine *Engine
}

func (s Disk) FreeSpace(ctx context.Context) (microvm.DiskCleanup, error) {
	before, total, err := admission.FilesystemSpace(s.engine.dataDir)
	if err != nil {
		return microvm.DiskCleanup{}, fmt.Errorf("read the machine disk usage before freeing space: %w", err)
	}
	reclaimed, freeErr := s.engine.templates.FreeSpace(ctx)
	after, _, err := admission.FilesystemSpace(s.engine.dataDir)
	if err != nil {
		return microvm.DiskCleanup{}, errors.Join(freeErr, fmt.Errorf("read the machine disk usage after freeing space: %w", err))
	}
	cleanup := microvm.DiskCleanup{FilesystemBytes: total, AvailableBytesBefore: before, AvailableBytesAfter: after}
	for _, item := range reclaimed {
		cleanup.Reclaimed = append(cleanup.Reclaimed, microvm.ReclaimedDisk{
			Kind: microvm.ReclaimedDiskKind(item.Kind), Item: item.Item, Bytes: item.Bytes,
		})
		cleanup.ReclaimedBytes += item.Bytes
	}
	return cleanup, freeErr
}
