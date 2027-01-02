// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package scopes

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	sdbus "github.com/coreos/go-systemd/v22/dbus"
	"github.com/godbus/dbus/v5"
	"github.com/snapflowio/microvm-go"
	"golang.org/x/sys/unix"
)

const (
	scopePrefix          = "snapflow-vm-"
	scopeSuffix          = ".scope"
	scopeJobMode         = "fail"
	scopeStopMode        = "replace"
	scopeJobDone         = "done"
	procRoot             = "/proc"
	cgroupFile           = "cgroup"
	unifiedCgroupPrefix  = "0::"
	cpuQuotaUnitPerCPU   = uint64(1_000_000)
	cpuWeightProperty    = "CPUWeight"
	collectInactiveUnits = "inactive-or-failed"
	noSuchUnitError      = "org.freedesktop.systemd1.NoSuchUnit"
	busLivenessInterval  = time.Second
)

var errBusClosed = errors.New("the system bus connection closed before the systemd job finished")

func ScopeName(id string) string {
	return scopePrefix + id + scopeSuffix
}

func Place(ctx context.Context, id string, pid int, limits Limits, logger *slog.Logger) error {
	return withSystemd(ctx, func(connection *sdbus.Conn) error {
		return place(ctx, connection, id, pid, limits, logger)
	})
}

func place(ctx context.Context, connection *sdbus.Conn, id string, pid int, limits Limits, logger *slog.Logger) error {
	properties := []sdbus.Property{
		sdbus.PropDescription("Snapflow microVM " + id),
		sdbus.PropPids(uint32(pid)),
		property("CollectMode", collectInactiveUnits),
		property("MemorySwapMax", uint64(0)),
	}
	pinning.Lock()
	defer pinning.Unlock()
	cpus, err := claimCores(ctx, connection, limits, logger)
	if err != nil {
		return fmt.Errorf("pin microVM %s: %w", id, err)
	}
	properties = append(properties, cpus...)
	if limits.CPUWeight > 0 {
		properties = append(properties, property(cpuWeightProperty, limits.CPUWeight))
	}
	if limits.MemoryBytes > 0 {
		properties = append(properties, property("MemoryMax", limits.MemoryBytes))
	}
	if limits.MemoryThrottleBytes > 0 {
		properties = append(properties, property("MemoryHigh", limits.MemoryThrottleBytes))
	}
	if limits.Tasks > 0 {
		properties = append(properties, property("TasksMax", limits.Tasks))
	}
	disks, err := diskLimits(limits)
	if err != nil {
		return fmt.Errorf("limit the disk IO of microVM %s: %w", id, err)
	}
	properties = append(properties, disks...)
	result := make(chan string, 1)
	if _, err := connection.StartTransientUnitContext(ctx, ScopeName(id), scopeJobMode, properties, result); err != nil {
		return fmt.Errorf("create scope for microVM %s: %w", id, err)
	}
	if err := awaitJob(ctx, connection, result); err != nil {
		return fmt.Errorf("create scope for microVM %s: %w", id, err)
	}
	return confirmPlaced(ctx, connection, id, pid)
}

func confirmPlaced(ctx context.Context, connection *sdbus.Conn, id string, pid int) error {
	cgroup, err := processCgroup(pid)
	if err == nil && path.Base(cgroup) == ScopeName(id) {
		return nil
	}
	if err == nil {
		err = fmt.Errorf("process %d is in %s", pid, cgroup)
	}
	placeErr := fmt.Errorf("place microVM %s in its scope: %w", id, err)
	if stopErr := stopScope(ctx, connection, ScopeName(id)); stopErr != nil {
		return errors.Join(placeErr, stopErr)
	}
	return placeErr
}

func stopScope(ctx context.Context, connection *sdbus.Conn, unit string) error {
	result := make(chan string, 1)
	if _, err := connection.StopUnitContext(ctx, unit, scopeStopMode, result); err != nil {
		return fmt.Errorf("stop the empty scope %s: %w", unit, err)
	}
	if err := awaitJob(ctx, connection, result); err != nil {
		return fmt.Errorf("stop the empty scope %s: %w", unit, err)
	}
	return nil
}

func unitGone(err error) bool {
	var busError dbus.Error
	if errors.As(err, &busError) {
		return busError.Name == noSuchUnitError
	}
	var busErrorPointer *dbus.Error
	return errors.As(err, &busErrorPointer) && busErrorPointer.Name == noSuchUnitError
}

func ProcessInScope(pid int, id string) (bool, error) {
	cgroup, err := processCgroup(pid)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return path.Base(cgroup) == ScopeName(id), nil
}

func processCgroup(pid int) (string, error) {
	data, err := os.ReadFile(filepath.Join(procRoot, strconv.Itoa(pid), cgroupFile))
	if err != nil {
		return "", fmt.Errorf("read the cgroup of process %d: %w", pid, err)
	}
	for line := range strings.Lines(string(data)) {
		if cgroup, ok := strings.CutPrefix(strings.TrimSpace(line), unifiedCgroupPrefix); ok {
			return cgroup, nil
		}
	}
	return "", fmt.Errorf("process %d has no cgroup v2 entry", pid)
}

func awaitJob(ctx context.Context, connection *sdbus.Conn, result <-chan string) error {
	liveness := time.NewTicker(busLivenessInterval)
	defer liveness.Stop()
	for {
		select {
		case outcome := <-result:
			if outcome != scopeJobDone {
				return fmt.Errorf("systemd job %s", outcome)
			}
			return nil
		case <-ctx.Done():
			return ctx.Err()
		case <-liveness.C:
			if !connection.Connected() {
				return errBusClosed
			}
		}
	}
}

func property(name string, value any) sdbus.Property {
	return sdbus.Property{Name: name, Value: dbus.MakeVariant(value)}
}

type deviceLimit struct {
	Path  string
	Limit uint64
}

func LimitSliceMemory(ctx context.Context, memoryMaxBytes uint64) error {
	return withSystemd(ctx, func(connection *sdbus.Conn) error {
		return limitSliceMemory(ctx, connection, memoryMaxBytes)
	})
}

func limitSliceMemory(ctx context.Context, connection *sdbus.Conn, memoryMaxBytes uint64) error {
	if err := applySlice(
		ctx, connection, microvm.SystemdSlice,
		property("MemoryMax", memoryMaxBytes),
		property("MemorySwapMax", uint64(0)),
	); err != nil {
		return fmt.Errorf("limit the memory of %s: %w", microvm.SystemdSlice, err)
	}
	return nil
}

func applySlice(ctx context.Context, connection *sdbus.Conn, unit string, properties ...sdbus.Property) error {
	setErr := connection.SetUnitPropertiesContext(ctx, unit, true, properties...)
	if setErr == nil {
		return nil
	}
	result := make(chan string, 1)
	if _, err := connection.StartTransientUnitContext(ctx, unit, scopeJobMode, properties, result); err != nil {
		return errors.Join(setErr, err)
	}
	if err := awaitJob(ctx, connection, result); err != nil {
		return errors.Join(setErr, err)
	}
	return nil
}

func SetDiskWriteLimits(ctx context.Context, id string, limits Limits) error {
	bandwidth, operations, err := deviceLimits(limits)
	if err != nil {
		return err
	}
	return withSystemd(ctx, func(connection *sdbus.Conn) error {
		if err := connection.SetUnitPropertiesContext(ctx, ScopeName(id), true,
			property("IOWriteBandwidthMax", bandwidth),
			property("IOWriteIOPSMax", operations),
		); err != nil {
			return fmt.Errorf("set disk write limits of microVM %s: %w", id, err)
		}
		return nil
	})
}

func diskLimits(limits Limits) ([]sdbus.Property, error) {
	bandwidth, operations, err := deviceLimits(limits)
	if err != nil || len(bandwidth) == 0 {
		return nil, err
	}
	return []sdbus.Property{
		property("IOReadBandwidthMax", bandwidth),
		property("IOWriteBandwidthMax", bandwidth),
		property("IOReadIOPSMax", operations),
		property("IOWriteIOPSMax", operations),
	}, nil
}

func deviceLimits(limits Limits) ([]deviceLimit, []deviceLimit, error) {
	paths, err := devicePaths(limits.DiskPaths)
	if err != nil {
		return nil, nil, err
	}
	bandwidth := make([]deviceLimit, 0, len(paths))
	operations := make([]deviceLimit, 0, len(paths))
	for _, path := range paths {
		bandwidth = append(bandwidth, deviceLimit{Path: path, Limit: limits.DiskBytesPerSecond})
		operations = append(operations, deviceLimit{Path: path, Limit: limits.DiskOperationsPerSecond})
	}
	return bandwidth, operations, nil
}

func devicePaths(paths []string) ([]string, error) {
	seen := make(map[uint64]struct{}, len(paths))
	distinct := make([]string, 0, len(paths))
	for _, path := range paths {
		if path == "" {
			continue
		}
		var stat unix.Stat_t
		if err := unix.Stat(path, &stat); err != nil {
			return nil, fmt.Errorf("find the device behind %s for its IO limits: %w", path, err)
		}
		if _, duplicate := seen[stat.Dev]; duplicate {
			continue
		}
		seen[stat.Dev] = struct{}{}
		distinct = append(distinct, path)
	}
	return distinct, nil
}
