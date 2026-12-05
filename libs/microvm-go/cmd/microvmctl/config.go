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

package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	envGuestRegistryURL = "MICROVMCTL_GUEST_REGISTRY_URL"
	envGuestBundles     = "MICROVMCTL_GUEST_BUNDLES"
	buildLogDirectory   = "build-logs"
	buildLogSuffix      = ".log"
)

func engineConfig(dataDir string, flags sessionFlags) (engine.Config, error) {
	registryURL := strings.TrimSpace(os.Getenv(envGuestRegistryURL))
	if registryURL == "" {
		return engine.Config{}, fmt.Errorf("set %s", envGuestRegistryURL)
	}
	bundles, err := guestBundles()
	if err != nil {
		return engine.Config{}, err
	}
	return engine.Config{
		DataDir: dataDir,
		Assets:  flags.assets,
		Guest: engine.GuestConfig{
			Bundles:     bundles,
			RegistryURL: registryURL,
		},
		Builds: engine.BuildConfig{
			Image:        microvm.DefaultBuilderImage,
			WorkspaceGiB: flags.builderWorkspaceGiB,
			LogPath: func(buildID string) (string, error) {
				return filepath.Join(dataDir, buildLogDirectory, buildID+buildLogSuffix), nil
			},
		},
		Offer: microvm.Offer{CPUVCPUs: microvm.AllAdmittable, MemoryGiB: microvm.AllAdmittable, DiskGiB: microvm.AllAdmittable},
	}, nil
}

func guestBundles() ([]guest.Bundle, error) {
	encoded := strings.TrimSpace(os.Getenv(envGuestBundles))
	if encoded == "" {
		return nil, nil
	}
	var bundles []guest.Bundle
	if err := json.Unmarshal([]byte(encoded), &bundles); err != nil {
		return nil, errors.Join(fmt.Errorf("decode %s", envGuestBundles), err)
	}
	return bundles, nil
}
