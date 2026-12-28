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

	"github.com/snapflowio/microvm-go"
)

type Volumes struct {
	engine *Engine
}

func (s Volumes) List(ctx context.Context) ([]microvm.Volume, error) {
	stored, err := s.engine.volumes.List(ctx)
	if err != nil {
		return nil, err
	}
	listed := make([]microvm.Volume, len(stored))
	for index, volume := range stored {
		listed[index] = volume.Info()
	}
	return listed, nil
}

func (s Volumes) Ensure(ctx context.Context, request microvm.EnsureVolumeRequest) (microvm.Volume, error) {
	volume, err := s.engine.volumes.Ensure(ctx, request)
	if err != nil {
		return microvm.Volume{}, err
	}
	return volume.Info(), nil
}

func (s Volumes) Resize(ctx context.Context, id string, sizeGiB int64) (microvm.Volume, error) {
	volume, err := s.engine.volumes.Resize(ctx, id, sizeGiB)
	if err != nil {
		return microvm.Volume{}, err
	}
	return volume.Info(), nil
}

func (s Volumes) Delete(ctx context.Context, id string) error {
	return s.engine.volumes.Delete(ctx, id)
}

func (s Volumes) Restore(ctx context.Context, id string, request microvm.RestoreVolumeRequest) error {
	return s.engine.volumes.RestoreBackup(ctx, id, request)
}

func (s Volumes) Backup(ctx context.Context, request microvm.VolumeBackupRequest) ([]microvm.VolumeBackupResult, error) {
	return s.engine.volumes.BackUpDetached(ctx, request)
}
