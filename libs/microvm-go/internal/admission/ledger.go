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

package admission

import (
	"context"
	"errors"
	"os"
	"strings"
	"time"
)

const (
	SupportDiskID          = "__machine_support__"
	ReclaimableDiskID      = "__reclaimable_disk__"
	volumePrefix           = "__volume__:"
	scratchPrefix          = "__scratch__:"
	supportDiskSampleEvery = 30 * time.Second
)

type DiskSample struct {
	Support      []Allocation
	ClaimedBytes uint64
}

type Records interface {
	InstanceAllocation(id string) (Resources, error)
	SampleDisk() (DiskSample, error)
}

func VolumeID(volumeID string) string {
	return volumePrefix + volumeID
}

func IsVolumeID(id string) bool {
	return strings.HasPrefix(id, volumePrefix)
}

func ScratchID(workspace string) string {
	return scratchPrefix + workspace
}

func ownsInstanceRecord(id string) bool {
	return !IsVolumeID(id) && !strings.HasPrefix(id, scratchPrefix)
}

func (c *Controller) Refresh(id string) {
	if c == nil {
		return
	}
	if !ownsInstanceRecord(id) {
		c.Remove(id)
		return
	}
	resources, err := c.records.InstanceAllocation(id)
	switch {
	case err == nil:
		c.Set(id, resources)
	case errors.Is(err, os.ErrNotExist):
		c.Remove(id)
	default:
		c.logger.Warn("could not refresh instance resource allocation", "instance_id", id, "error", err)
	}
}

func (c *Controller) SampleDisk() error {
	c.sampling.Lock()
	defer c.sampling.Unlock()
	sample, err := c.records.SampleDisk()
	if err != nil {
		return err
	}
	for _, allocation := range sample.Support {
		c.Set(allocation.ID, allocation.Resources)
	}
	capacity, err := c.probe(sample.ClaimedBytes)
	if err != nil {
		return err
	}
	return c.updateCapacity(capacity)
}

func (c *Controller) RequestSample() {
	if c == nil {
		return
	}
	select {
	case c.samples <- struct{}{}:
	default:
	}
}

func (c *Controller) Supervise(ctx context.Context) {
	ticker := time.NewTicker(supportDiskSampleEvery)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		case <-c.samples:
		}
		if err := c.SampleDisk(); err != nil {
			c.logger.WarnContext(ctx, "could not sample machine disk usage", "error", err)
		}
	}
}
