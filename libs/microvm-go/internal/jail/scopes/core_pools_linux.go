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
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	sdbus "github.com/coreos/go-systemd/v22/dbus"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/jail/topology"
)

const (
	sliceSuffix         = ".slice"
	sliceUnitType       = "Slice"
	sharedPoolName      = "shared"
	poolNameBytes       = 8
	allowedCPUsProperty = "AllowedCPUs"
	controlGroupField   = "ControlGroup"
	cpusetFile          = "cpuset.cpus"
	cpuWeightFile       = "cpu.weight"
	cgroupEventsFile    = "cgroup.events"
	populatedField      = "populated"
	milliPerWeight      = 10
	bitsPerByte         = 8
	coreRebalanceEvery  = 30 * time.Second
)

var pinning sync.Mutex //nolint:gochecknoglobals // the cores belong to the machine, so every Place in the process must share one lock

type coreUse struct {
	held  map[int]bool
	pools []corePool
	empty []string
}

func SuperviseCores(ctx context.Context, offered int, logger *slog.Logger) {
	ticker := time.NewTicker(coreRebalanceEvery)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		if err := withSystemd(ctx, func(connection *sdbus.Conn) error { return rebalanceCores(ctx, connection, offered, logger) }); err != nil {
			logger.WarnContext(ctx, "could not share out the spare CPU cores", "error", err)
		}
	}
}

func rebalanceCores(ctx context.Context, connection *sdbus.Conn, offered int, logger *slog.Logger) error {
	pinning.Lock()
	defer pinning.Unlock()
	_, err := assignCores(ctx, connection, coreRequest{offered: offered}, corePool{}, logger)
	return err
}

func claimCores(ctx context.Context, connection *sdbus.Conn, limits Limits, logger *slog.Logger) ([]sdbus.Property, error) {
	quota := property("CPUQuotaPerSecUSec", uint64(limits.CPUs)*cpuQuotaUnitPerCPU)
	if limits.Share == nil {
		cpus, err := assignCores(ctx, connection, coreRequest{dedicated: limits.CPUs, offered: limits.OfferedCPUs}, corePool{}, logger)
		if err != nil {
			return nil, err
		}
		return []sdbus.Property{sdbus.PropSlice(microvm.SystemdSlice), quota, property(allowedCPUsProperty, cpuMask(cpus))}, nil
	}
	unit, err := poolSlice(limits.Share.Group)
	if err != nil {
		return nil, err
	}
	weight := uint64(limits.Share.GuaranteedMilliVCPUs+milliPerWeight-1) / milliPerWeight
	joining := corePool{unit: unit, guaranteedMilli: weight * milliPerWeight}
	if _, err := assignCores(ctx, connection, coreRequest{offered: limits.OfferedCPUs}, joining, logger); err != nil {
		return nil, err
	}
	return []sdbus.Property{sdbus.PropSlice(unit), quota, property(cpuWeightProperty, weight)}, nil
}

func poolSlice(group string) (string, error) {
	everyone, err := topology.SharesCoresAcrossGroups()
	if err != nil {
		return "", err
	}
	name := sharedPoolName
	if !everyone {
		digest := sha256.Sum256([]byte(group))
		name = hex.EncodeToString(digest[:poolNameBytes])
	}
	return poolSlicePrefix() + name + sliceSuffix, nil
}

func poolSlicePrefix() string {
	return strings.TrimSuffix(microvm.SystemdSlice, sliceSuffix) + "-"
}

func assignCores(
	ctx context.Context,
	connection *sdbus.Conn,
	request coreRequest,
	joining corePool,
	logger *slog.Logger,
) ([]int, error) {
	cores, err := topology.Cores()
	if err != nil {
		return nil, err
	}
	use, err := observeCores(ctx, connection)
	if err != nil {
		return nil, err
	}
	current := use.pools
	request.cores, request.held, request.pools = cores, use.held, withPool(current, joining)
	plan, err := planCores(request)
	if err != nil {
		return nil, err
	}
	if err := applyPools(ctx, connection, current, plan.pools); err != nil {
		return nil, err
	}
	for _, unit := range use.empty {
		if unit == joining.unit {
			continue
		}
		if err := stopScope(ctx, connection, unit); err != nil && !unitGone(err) {
			logger.WarnContext(ctx, "could not reclaim an empty microVM unit", "unit", unit, "error", err)
		}
	}
	return plan.dedicated, nil
}

func withPool(pools []corePool, joining corePool) []corePool {
	if joining.unit == "" {
		return pools
	}
	joined := slices.Clone(pools)
	index := slices.IndexFunc(joined, func(pool corePool) bool { return pool.unit == joining.unit })
	if index < 0 {
		return append(joined, joining)
	}
	joined[index].guaranteedMilli += joining.guaranteedMilli
	return joined
}

func applyPools(ctx context.Context, connection *sdbus.Conn, current, target []corePool) error {
	held := make(map[string][]int, len(current))
	for _, pool := range current {
		held[pool.unit] = pool.cpus
	}
	for _, pool := range target {
		kept := slices.DeleteFunc(slices.Clone(held[pool.unit]), func(cpu int) bool { return !slices.Contains(pool.cpus, cpu) })
		if len(kept) == 0 || len(kept) == len(held[pool.unit]) {
			continue
		}
		if err := setPoolCPUs(ctx, connection, pool.unit, kept); err != nil {
			return err
		}
		held[pool.unit] = kept
	}
	for _, pool := range target {
		if len(pool.cpus) == len(held[pool.unit]) {
			continue
		}
		if err := setPoolCPUs(ctx, connection, pool.unit, pool.cpus); err != nil {
			return err
		}
	}
	return nil
}

func setPoolCPUs(ctx context.Context, connection *sdbus.Conn, unit string, cpus []int) error {
	if err := applySlice(ctx, connection, unit, property(allowedCPUsProperty, cpuMask(cpus))); err != nil {
		return fmt.Errorf("set the CPUs of %s: %w", unit, err)
	}
	return nil
}

func observeCores(ctx context.Context, connection *sdbus.Conn) (coreUse, error) {
	use := coreUse{held: map[int]bool{}}
	group, err := connection.GetUnitTypePropertyContext(ctx, microvm.SystemdSlice, sliceUnitType, controlGroupField)
	if unitGone(err) {
		return use, nil
	}
	if err != nil {
		return coreUse{}, fmt.Errorf("find the control group of %s: %w", microvm.SystemdSlice, err)
	}
	path, ok := group.Value.Value().(string)
	if !ok {
		return coreUse{}, fmt.Errorf("find the control group of %s: unexpected value %v", microvm.SystemdSlice, group.Value)
	}
	if path == "" {
		return use, nil
	}
	root := filepath.Join(cgroupMountRoot, path)
	units, err := childGroups(root)
	if err != nil {
		return coreUse{}, err
	}
	for _, unit := range units {
		if err := use.observe(filepath.Join(root, unit)); err != nil && !errors.Is(err, os.ErrNotExist) {
			return coreUse{}, fmt.Errorf("read the CPUs of %s: %w", unit, err)
		}
	}
	return use, nil
}

func (use *coreUse) observe(group string) error {
	unit := filepath.Base(group)
	isPool := strings.HasPrefix(unit, poolSlicePrefix())
	if !isPool && !strings.HasPrefix(unit, scopePrefix) {
		return nil
	}
	populated, err := readCounter(filepath.Join(group, cgroupEventsFile), populatedField)
	if err != nil {
		return err
	}
	if populated == 0 {
		use.empty = append(use.empty, unit)
		return nil
	}
	list, err := os.ReadFile(filepath.Join(group, cpusetFile))
	if err != nil {
		return err
	}
	cpus, err := topology.ParseCPUList(string(list))
	if err != nil {
		return err
	}
	if !isPool {
		for _, cpu := range cpus {
			use.held[cpu] = true
		}
		return nil
	}
	guaranteed, err := guaranteedMilli(group)
	if err != nil {
		return err
	}
	if guaranteed == 0 {
		use.empty = append(use.empty, unit)
		return nil
	}
	use.pools = append(use.pools, corePool{unit: unit, guaranteedMilli: guaranteed, cpus: cpus})
	return nil
}

func guaranteedMilli(pool string) (uint64, error) {
	scopes, err := childGroups(pool)
	if err != nil {
		return 0, err
	}
	total := uint64(0)
	for _, scope := range scopes {
		weight, err := scopeWeight(filepath.Join(pool, scope))
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return 0, err
		}
		total += weight * milliPerWeight
	}
	return total, nil
}

func scopeWeight(scope string) (uint64, error) {
	populated, err := readCounter(filepath.Join(scope, cgroupEventsFile), populatedField)
	if err != nil || populated == 0 {
		return 0, err
	}
	value, err := os.ReadFile(filepath.Join(scope, cpuWeightFile))
	if err != nil {
		return 0, err
	}
	weight, err := strconv.ParseUint(strings.TrimSpace(string(value)), counterBase, counterBits)
	if err != nil {
		return 0, fmt.Errorf("parse the CPU weight of %s: %w", filepath.Base(scope), err)
	}
	return weight, nil
}

func childGroups(group string) ([]string, error) {
	entries, err := os.ReadDir(group)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("list the control groups in %s: %w", group, err)
	}
	var groups []string
	for _, entry := range entries {
		if entry.IsDir() {
			groups = append(groups, entry.Name())
		}
	}
	return groups, nil
}

func cpuMask(cpus []int) []byte {
	mask := make([]byte, slices.Max(cpus)/bitsPerByte+1)
	for _, cpu := range cpus {
		mask[cpu/bitsPerByte] |= 1 << (cpu % bitsPerByte)
	}
	return mask
}
