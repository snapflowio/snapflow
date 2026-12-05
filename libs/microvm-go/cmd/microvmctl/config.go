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
	"runtime"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	envGuestRegistryURL = "MICROVMCTL_GUEST_REGISTRY_URL"
	envGuestBundles     = "MICROVMCTL_GUEST_BUNDLES"
	builderWorkspaceGiB = 8
	buildLogDirectory   = "build-logs"
	buildLogSuffix      = ".log"
	releaseManifestName = "manifest.json"
	roleCloudHypervisor = "cloud-hypervisor"
	roleKernel          = "kernel"
	roleInitrd          = "initrd"
)

type releaseFile struct {
	Role    string `json:"role"`
	Path    string `json:"path"`
	Version string `json:"version"`
}

func platform() string {
	return runtime.GOOS + "/" + runtime.GOARCH
}

func engineConfig(dataDir, release string) (engine.Config, error) {
	assets, err := releaseAssets(release)
	if err != nil {
		return engine.Config{}, err
	}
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
		Assets:  assets,
		Guest: engine.GuestConfig{
			Platform:    platform(),
			Bundles:     bundles,
			RegistryURL: registryURL,
		},
		Builds: engine.BuildConfig{
			Image:        microvm.DefaultBuilderImage,
			WorkspaceGiB: builderWorkspaceGiB,
			LogPath: func(buildID string) (string, error) {
				return filepath.Join(dataDir, buildLogDirectory, buildID+buildLogSuffix), nil
			},
		},
		Offer: microvm.Offer{CPUVCPUs: microvm.AllAdmittable, MemoryGiB: microvm.AllAdmittable, DiskGiB: microvm.AllAdmittable},
	}, nil
}

func releaseAssets(release string) (engine.Assets, error) {
	manifestPath := filepath.Join(release, releaseManifestName)
	encoded, err := os.ReadFile(manifestPath)
	if err != nil {
		return engine.Assets{}, fmt.Errorf("read the Snapflow release manifest: %w", err)
	}
	var manifest struct {
		Files []releaseFile `json:"files"`
	}
	if err := json.Unmarshal(encoded, &manifest); err != nil {
		return engine.Assets{}, fmt.Errorf("decode %s: %w", manifestPath, err)
	}
	files := make(map[string]releaseFile, len(manifest.Files))
	for _, file := range manifest.Files {
		files[file.Role] = file
	}
	for _, role := range []string{roleCloudHypervisor, roleKernel, roleInitrd} {
		if _, found := files[role]; !found {
			return engine.Assets{}, fmt.Errorf("%s has no %s file", manifestPath, role)
		}
	}
	return engine.Assets{
		CloudHypervisor:        filepath.Join(release, files[roleCloudHypervisor].Path),
		CloudHypervisorVersion: files[roleCloudHypervisor].Version,
		Kernel:                 filepath.Join(release, files[roleKernel].Path),
		Initrd:                 filepath.Join(release, files[roleInitrd].Path),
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
