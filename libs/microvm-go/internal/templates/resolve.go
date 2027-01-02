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

package templates

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const templateContainers = 1

type guestConfiguration struct {
	PlatformBundles []guest.Bundle   `json:"platformBundles,omitempty"`
	Memory          vmm.MemoryPolicy `json:"memory"`
	SerialConsole   bool             `json:"serialConsole"`
}

type bootDigests struct {
	vmm    string
	kernel string
	initrd string
}

type environment struct {
	boot          bootDigests
	networkDigest string
	fingerprint   machineFingerprint
}

func (environment environment) apply(key *Key, guestConfigDigest string) {
	key.CacheFormat = datadir.CacheFormat
	key.VMMDigest = environment.boot.vmm
	key.KernelDigest = environment.boot.kernel
	key.InitrdDigest = environment.boot.initrd
	key.GuestConfigDigest = guestConfigDigest
	key.NetworkDigest = environment.networkDigest
	key.CPUSignature = environment.fingerprint.CPUSignature
	key.MachineKernelRelease = environment.fingerprint.KernelRelease
}

func (c *Cache) Eligible(request microvm.CreateRequest) bool {
	return request.UseTemplate &&
		request.InitialState != microvm.InitialStateStopped &&
		c.cloneable() &&
		request.GPUQuota == 0 &&
		!request.DirectIO &&
		len(request.Pod.Containers) == templateContainers &&
		len(request.Volumes) == 0
}

func (c *Cache) ResolveKey(ctx context.Context, request microvm.CreateRequest) (Key, images.Record, error) {
	if len(request.Pod.Containers) != templateContainers {
		return Key{}, images.Record{}, fmt.Errorf("templates hold pods of %d container, the pod has %d", templateContainers, len(request.Pod.Containers))
	}
	record, err := c.images.Ensure(ctx, request.Pod.Containers[0].Image, request.Registry, request.Platform, request.ImagePullPolicy)
	if err != nil {
		return Key{}, images.Record{}, fmt.Errorf("resolve template image: %w", err)
	}
	platform, err := imageref.ParsePlatform(record.Platform)
	if err != nil {
		return Key{}, images.Record{}, fmt.Errorf("parse template platform: %w", err)
	}
	environment, err := c.environment(ctx)
	if err != nil {
		return Key{}, images.Record{}, err
	}
	bundles, guestConfigDigest, err := c.guestConfiguration(request.Capabilities)
	if err != nil {
		return Key{}, images.Record{}, err
	}
	platformBundleDigests, err := c.resolvePlatformBundles(ctx, platform.String(), bundles)
	if err != nil {
		return Key{}, images.Record{}, err
	}
	key := Key{
		ImageDigests:          []string{record.Digest},
		PlatformBundleDigests: platformBundleDigests,
		Platform:              record.Platform,
		CPUVCPUs:              request.CPUQuota,
		MemoryGiB:             request.MemoryQuota,
		StorageGiB:            request.StorageQuota,
	}
	environment.apply(&key, guestConfigDigest)
	return key, record, nil
}

func (c *Cache) currentKey(ctx context.Context, stored Key, request microvm.CreateRequest) (Key, error) {
	environment, err := c.environment(ctx)
	if err != nil {
		return Key{}, err
	}
	_, guestConfigDigest, err := c.guestConfiguration(request.Capabilities)
	if err != nil {
		return Key{}, err
	}
	current := stored
	current.ImageDigests = slices.Clone(stored.ImageDigests)
	current.PlatformBundleDigests = slices.Clone(stored.PlatformBundleDigests)
	environment.apply(&current, guestConfigDigest)
	return current, nil
}

func (c *Cache) environment(ctx context.Context) (environment, error) {
	boot, err := c.bootDigests(ctx)
	if err != nil {
		return environment{}, err
	}
	networkDigest, err := digestJSON(c.networkConfig)
	if err != nil {
		return environment{}, fmt.Errorf("encode template network configuration: %w", err)
	}
	if c.fingerprintErr != nil {
		return environment{}, c.fingerprintErr
	}
	return environment{boot: boot, networkDigest: networkDigest, fingerprint: c.fingerprint}, nil
}

func (c *Cache) bootDigests(ctx context.Context) (bootDigests, error) {
	assets, err := c.launcher.ResolveAssets(ctx)
	if err != nil {
		return bootDigests{}, fmt.Errorf("resolve template boot assets: %w", err)
	}
	vmmDigest, err := c.digestFile(assets.HypervisorBinary)
	if err != nil {
		return bootDigests{}, fmt.Errorf("digest Cloud Hypervisor binary: %w", err)
	}
	kernelDigest, err := c.digestFile(assets.KernelPath)
	if err != nil {
		return bootDigests{}, fmt.Errorf("digest guest kernel: %w", err)
	}
	initrdDigest, err := c.digestFile(assets.InitrdPath)
	if err != nil {
		return bootDigests{}, fmt.Errorf("digest guest init initrd: %w", err)
	}
	return bootDigests{vmm: vmmDigest, kernel: kernelDigest, initrd: initrdDigest}, nil
}

func (c *Cache) guestConfiguration(capabilities []guest.Feature) ([]guest.Bundle, string, error) {
	bundles, err := c.images.SelectBundles(capabilities)
	if err != nil {
		return nil, "", err
	}
	policy := c.launcher.BootPolicy()
	digest, err := digestJSON(guestConfiguration{
		PlatformBundles: bundles,
		Memory:          policy.Memory,
		SerialConsole:   policy.SerialConsole,
	})
	if err != nil {
		return nil, "", fmt.Errorf("encode template guest configuration: %w", err)
	}
	return bundles, digest, nil
}

func (c *Cache) resolvePlatformBundles(ctx context.Context, platform string, bundles []guest.Bundle) ([]string, error) {
	digests := make([]string, 0, len(bundles))
	for _, bundle := range bundles {
		record, err := c.images.ResolveBundle(ctx, bundle, platform)
		if err != nil {
			return nil, fmt.Errorf("resolve template platform bundle %q: %w", bundle.Name, err)
		}
		digests = append(digests, record.Digest)
	}
	return digests, nil
}

func digestJSON(value any) (string, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	digest := sha256.Sum256(data)
	return hex.EncodeToString(digest[:]), nil
}

func templateImageDisk(metadata instancestore.Record) string {
	if len(metadata.ContainerImages) != templateContainers {
		return ""
	}
	return metadata.ContainerImages[0].Disk
}
