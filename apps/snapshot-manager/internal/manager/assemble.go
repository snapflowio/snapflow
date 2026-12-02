// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package manager

import (
	"log/slog"
	"sync"

	"github.com/snapflowio/snapshot-manager/internal/buildcache"
	"github.com/snapflowio/snapshot-manager/internal/garbage"
	"github.com/snapflowio/snapshot-manager/internal/registry"
)

const (
	registryComponentName   = "registry"
	buildCacheComponentName = "build cache janitor"
	garbageComponentName    = "registry garbage collector"
)

func assemble(config Config, logger *slog.Logger, version string) (componentSet, error) {
	var components componentSet
	writes := &sync.RWMutex{}
	registryServer, err := registry.New(config.Registry, logger, version, writes)
	if err != nil {
		return nil, err
	}
	components.register(registryComponentName, registryServer)
	storage, err := registry.DistributionStorage(config.Registry)
	if err != nil {
		return nil, err
	}
	components.register(buildCacheComponentName, buildcache.New(storage, writes, config.Garbage.GracePeriod, logger))
	components.register(garbageComponentName, garbage.New(storage, writes, config.Garbage, logger))
	return components, nil
}
