// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package telemetry

import (
	"container/ring"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/load"
	"github.com/shirou/gopsutil/v4/mem"
	microvmtypes "github.com/snapflowio/microvm-go/types"
	"github.com/snapflowio/snapflow/internal/agent/readiness"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	metricsCollectionTimeout = 30 * time.Second
	metricsRetryInterval     = time.Second
	bytesPerMiB              = 1 << 20
	bytesPerGiB              = 1 << 30
	fullPercentage           = 100
	cpuWindowSize            = 60
	sampleInterval           = 5 * time.Second
)

func offerUsagePercentage(offered int64, unitBytes, availableBytes uint64) float32 {
	if offered <= 0 {
		return 0
	}
	offeredBytes := uint64(offered) * unitBytes
	if availableBytes >= offeredBytes {
		return 0
	}
	return float32(offeredBytes-availableBytes) / float32(offeredBytes) * fullPercentage
}

type RuntimeSource interface {
	AllocatedResources(context.Context) (microvmtypes.AllocatedResources, error)
	SupportResources(context.Context) (microvmtypes.AllocatedResources, error)
	Capacity(context.Context) (microvmtypes.MachineCapacity, error)
	ImageCount(context.Context) (int, error)
	RuntimeInventory(context.Context) ([]microvmtypes.RuntimeObservation, error)
}

var _ readiness.Collector = (*Collector)(nil)

type Collector struct {
	runtime RuntimeSource
	dataDir string
	log     *slog.Logger

	cpuRing  *ring.Ring
	cpuMutex sync.RWMutex

	resourcesMutex      sync.RWMutex
	allocated           microvmtypes.AllocatedResources
	support             microvmtypes.AllocatedResources
	startedSandboxCount float32
}

type CPUSnapshot struct {
	timestamp  time.Time
	cpuPercent float64
}

func NewCollector(dataDir string, runtime RuntimeSource) *Collector {
	return &Collector{
		log:     slog.Default().With(slog.String("component", "metrics")),
		runtime: runtime,
		dataDir: dataDir,
		cpuRing: ring.New(cpuWindowSize),
	}
}

func (c *Collector) Run(ctx context.Context) error {
	var samplers sync.WaitGroup
	samplers.Go(func() { c.snapshotCPUUsage(ctx) })
	samplers.Go(func() { c.snapshotAllocatedResources(ctx) })
	samplers.Wait()
	return nil
}

func (c *Collector) Collect(ctx context.Context) (*readiness.HostMetrics, error) {
	timeoutCtx, cancel := context.WithTimeout(ctx, metricsCollectionTimeout)
	defer cancel()

	for {
		metrics, err := c.collect(timeoutCtx)
		if err == nil {
			return metrics, nil
		}
		c.log.DebugContext(ctx, "Failed to collect metrics", "error", err)
		if !reconnect.Wait(timeoutCtx, metricsRetryInterval) {
			return nil, fmt.Errorf("collect host metrics: %w", errors.Join(timeoutCtx.Err(), err))
		}
	}
}

func (c *Collector) collect(ctx context.Context) (*readiness.HostMetrics, error) {
	metrics := &readiness.HostMetrics{}

	cpuCount, err := cpu.CountsWithContext(ctx, true)
	if err != nil {
		return nil, fmt.Errorf("failed to collect CPU count: %w", err)
	}
	loadAvg, err := load.AvgWithContext(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to collect CPU load averages: %w", err)
	}
	if cpuCount <= 0 {
		return nil, errors.New("host CPU count must be greater than zero")
	}
	metrics.CPULoadAverage = float32(loadAvg.Load15) / float32(cpuCount)

	cpuUsage, err := c.collectCPUUsageAverage()
	if err != nil {
		return nil, fmt.Errorf("failed to collect CPU usage: %w", err)
	}
	metrics.CPUUsagePercentage = float32(cpuUsage)

	capacity, err := c.runtime.Capacity(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get admission capacity: %w", err)
	}

	memStats, err := mem.VirtualMemoryWithContext(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to collect memory usage: %w", err)
	}
	metrics.MemoryUsagePercentage = offerUsagePercentage(capacity.MemoryMiB, bytesPerMiB, memStats.Available)

	diskStats, err := disk.UsageWithContext(ctx, c.dataDir)
	if err != nil {
		return nil, fmt.Errorf("failed to collect disk usage: %w", err)
	}
	metrics.DiskUsagePercentage = offerUsagePercentage(capacity.DiskGiB, bytesPerGiB, diskStats.Free)

	metrics.CPUCapacity = float32(capacity.CPUVCPUs)
	metrics.AllocatableMemoryMiB = capacity.MemoryMiB
	metrics.VMMemoryOverheadMiB = capacity.VMMemoryOverheadMiB
	metrics.VCPUGranularity = capacity.CPUGranularity
	metrics.DiskCapacityGiB = float32(capacity.DiskGiB)
	metrics.GPUCapacity = int(capacity.GPUCount)

	imageCount, err := c.runtime.ImageCount(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get snapshot count: %w", err)
	}
	metrics.SnapshotCount = float32(imageCount)

	c.resourcesMutex.RLock()
	metrics.AllocatedCPU = float32(c.allocated.CPUVCPUs)
	metrics.AllocatedMemoryMiB = c.allocated.MemoryMiB
	metrics.AllocatedDiskGiB = float32(c.allocated.DiskGiB)
	metrics.SupportCPU = float32(c.support.CPUVCPUs)
	metrics.SupportMemoryMiB = c.support.MemoryMiB
	metrics.SupportDiskGiB = float32(c.support.DiskGiB)
	metrics.StartedSandboxCount = c.startedSandboxCount
	c.resourcesMutex.RUnlock()

	return metrics, nil
}

func (c *Collector) snapshotCPUUsage(ctx context.Context) {
	c.recordCPUUsage(ctx)
	ticker := time.NewTicker(sampleInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			c.log.InfoContext(ctx, "CPU usage snapshotting stopped")
			return
		case <-ticker.C:
			c.recordCPUUsage(ctx)
		}
	}
}

func (c *Collector) recordCPUUsage(ctx context.Context) {
	cpuPercent, err := cpu.PercentWithContext(ctx, 0, false)
	if err != nil {
		c.log.WarnContext(ctx, "Failed to collect next CPU usage ring", "error", err)
		return
	}
	if len(cpuPercent) == 0 {
		c.log.WarnContext(ctx, "CPU usage sample is empty")
		return
	}
	c.cpuMutex.Lock()
	c.cpuRing.Value = CPUSnapshot{timestamp: time.Now(), cpuPercent: cpuPercent[0]}
	c.cpuRing = c.cpuRing.Next()
	c.cpuMutex.Unlock()
}

func (c *Collector) collectCPUUsageAverage() (float64, error) {
	var total float64
	var count int

	c.cpuMutex.RLock()
	defer c.cpuMutex.RUnlock()

	c.cpuRing.Do(func(x any) {
		if x != nil {
			snapshot, ok := x.(CPUSnapshot)
			if !ok {
				return
			}

			total += snapshot.cpuPercent
			count++
		}
	})

	if count == 0 {
		return 0, errors.New("host CPU metrics are not yet available")
	}

	return total / float64(count), nil
}

func (c *Collector) snapshotAllocatedResources(ctx context.Context) {
	c.recordAllocatedResources(ctx)
	ticker := time.NewTicker(sampleInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			c.log.InfoContext(ctx, "Allocated resources snapshotting stopped")
			return
		case <-ticker.C:
			c.recordAllocatedResources(ctx)
		}
	}
}

func (c *Collector) recordAllocatedResources(ctx context.Context) {
	allocated, err := c.runtime.AllocatedResources(ctx)
	if err != nil {
		c.log.ErrorContext(ctx, "Failed to inspect allocated microVM resources", "error", err)
		return
	}
	support, err := c.runtime.SupportResources(ctx)
	if err != nil {
		c.log.ErrorContext(ctx, "Failed to inspect microVM support resources", "error", err)
		return
	}
	inventory, err := c.runtime.RuntimeInventory(ctx)
	if err != nil {
		c.log.ErrorContext(ctx, "Failed to inspect microVM inventory", "error", err)
		return
	}
	var startedSandboxCount float32
	for _, observation := range inventory {
		if observation.Info.State == microvmtypes.RuntimeStateStarted {
			startedSandboxCount++
		}
	}

	c.resourcesMutex.Lock()
	c.allocated = allocated
	c.support = support
	c.startedSandboxCount = startedSandboxCount
	c.resourcesMutex.Unlock()
}
