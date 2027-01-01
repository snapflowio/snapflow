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

package datadir

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	DiscardedSnapshotPrefix = "discarded-"
	StagedSnapshotName      = "staged"
	maxInstanceIDLength     = 128
)

func ValidateInstanceID(id string) error {
	if id == "" || id == "." || id == ".." || len(id) > maxInstanceIDLength || filepath.Base(id) != id || strings.ContainsRune(id, 0) {
		return fmt.Errorf("invalid instance id %q", id)
	}
	return nil
}

type Layout struct {
	dataDir string
}

func New(dataDir string) Layout {
	return Layout{dataDir: dataDir}
}

func (p Layout) DataDir() string {
	return p.dataDir
}

func (p Layout) SystemDir() string {
	return filepath.Join(p.dataDir, "system")
}

func (p Layout) SystemNetwork() string {
	return filepath.Join(p.SystemDir(), "network")
}

func (p Layout) SystemNetworkProbe() string {
	return filepath.Join(p.SystemDir(), "network-probe")
}

func (p Layout) SystemOCICache() string {
	return filepath.Join(p.SystemDir(), "oci-cache")
}

func (p Layout) SystemBuildsDir() string {
	return filepath.Join(p.SystemDir(), "builds")
}

func (p Layout) SystemRegistryAuthDir() string {
	return filepath.Join(p.SystemDir(), "registry-auth")
}

func (p Layout) SystemBuildersDir() string {
	return filepath.Join(p.SystemDir(), "builders")
}

func (p Layout) SystemBuilderState(key string) string {
	return filepath.Join(p.SystemBuildersDir(), key, "state.ext4")
}

func (p Layout) SystemGPULeasesDir() string {
	return filepath.Join(p.SystemDir(), "gpu-leases")
}

func (p Layout) SystemGPULease(id string) string {
	return filepath.Join(p.SystemGPULeasesDir(), id+".json")
}

func (p Layout) SystemGPUDriverDir() string {
	return filepath.Join(p.SystemDir(), "gpu-driver")
}

func (p Layout) SystemGPUQuarantineDir() string {
	return filepath.Join(p.SystemDir(), "gpu-quarantine")
}

func (p Layout) SystemGPUCardsDir() string {
	return filepath.Join(p.SystemDir(), "gpu-cards")
}

func (p Layout) SystemGPUScreenDir() string {
	return filepath.Join(p.SystemDir(), "gpu-screens")
}

func (p Layout) SystemOverlayTemplate(sizeBytes int64) string {
	return filepath.Join(p.SystemDir(), "overlays", "ext4-"+strconv.FormatInt(sizeBytes, 10)+".raw")
}

func (p Layout) SystemTemplatesDir() string {
	return filepath.Join(p.SystemDir(), "templates")
}

func (p Layout) SystemTemplate(key string) string {
	return filepath.Join(p.SystemTemplatesDir(), key)
}

func (p Layout) SystemTemplateManifest(key string) string {
	return filepath.Join(p.SystemTemplate(key), "manifest.json")
}

func (p Layout) SystemEnvironments() string {
	return filepath.Join(p.SystemDir(), "environments.json")
}

func (p Layout) SystemJailIdentitiesDir() string {
	return filepath.Join(p.SystemDir(), "jail-identities")
}

func (p Layout) SystemImageEntitlementKey() string {
	return filepath.Join(p.SystemDir(), "image-entitlement.key")
}

func (p Layout) SystemNetworkProbeLock() string {
	return filepath.Join(p.SystemDir(), "network-probe.lock")
}

func (p Layout) SystemSharedAccessLock() string {
	return filepath.Join(p.SystemDir(), "shared-access.lock")
}

func (p Layout) SystemVolumeBackupsDir() string {
	return filepath.Join(p.SystemDir(), "volume-backups")
}

func (p Layout) SystemVolumeBackup(id string) string {
	return filepath.Join(p.SystemVolumeBackupsDir(), id)
}

func (p Layout) SystemBootFailuresDir() string {
	return filepath.Join(p.SystemDir(), "boot-failures")
}

func (p Layout) SystemBootFailure(id string) string {
	return filepath.Join(p.SystemBootFailuresDir(), id)
}

const CacheFormat = "v1"

const ImageDiskName = "rootfs.erofs"

const snapshotsDirName = "snapshots"

func (p Layout) ImagesDir() string {
	return filepath.Join(p.dataDir, "images", CacheFormat)
}

const (
	registryPortSeparator          = ":"
	registryPortDirectorySeparator = "_"
	repositoryPathSeparator        = "/"
)

func (p Layout) ImageRepositoryDir(repository string) string {
	return filepath.Join(p.ImagesDir(), filepath.FromSlash(imageRepositoryDirName(repository)))
}

func ImageRepositoryFromDir(relative string) string {
	domain, rest, _ := strings.Cut(filepath.ToSlash(relative), repositoryPathSeparator)
	return strings.Replace(domain, registryPortDirectorySeparator, registryPortSeparator, 1) + repositoryPathSeparator + rest
}

func imageRepositoryDirName(repository string) string {
	domain, rest, _ := strings.Cut(repository, repositoryPathSeparator)
	return strings.Replace(domain, registryPortSeparator, registryPortDirectorySeparator, 1) + repositoryPathSeparator + rest
}

func (p Layout) ImageDigestDir(repository, digestHex string) string {
	return filepath.Join(p.ImageRepositoryDir(repository), digestHex)
}

func (p Layout) ImageDisk(repository, digestHex string) string {
	return filepath.Join(p.ImageDigestDir(repository, digestHex), ImageDiskName)
}

func (p Layout) ImageMetadata(repository, digestHex string) string {
	return filepath.Join(p.ImageDigestDir(repository, digestHex), "metadata.json")
}

func (p Layout) ImageTagLink(repository, tag string) string {
	return filepath.Join(p.ImageRepositoryDir(repository), tag)
}

const imageDigestAliasPrefix = "@"

func (p Layout) ImageDigestAliasLink(repository, digestHex string) string {
	return filepath.Join(p.ImageRepositoryDir(repository), imageDigestAliasPrefix+digestHex)
}

func (p Layout) HoldsWorkloads() (bool, error) {
	for _, directory := range []string{p.InstancesDir(), p.VolumesDir()} {
		entries, err := os.ReadDir(directory)
		if err != nil && !errors.Is(err, fs.ErrNotExist) {
			return false, fmt.Errorf("look for workloads: %w", err)
		}
		if len(entries) > 0 {
			return true, nil
		}
	}
	return false, nil
}

func (p Layout) InstancesDir() string {
	return filepath.Join(p.dataDir, "instances")
}

func (p Layout) VolumesDir() string {
	return filepath.Join(p.dataDir, "volumes")
}

func (p Layout) VolumeDir(id string) string {
	return filepath.Join(p.VolumesDir(), id)
}

func (p Layout) VolumeData(id string) string {
	return filepath.Join(p.VolumeDir(id), "data.raw")
}

func (p Layout) VolumeMetadata(id string) string {
	return filepath.Join(p.VolumeDir(id), "metadata.json")
}

func (p Layout) InstanceDir(id string) string {
	return filepath.Join(p.InstancesDir(), id)
}

func (p Layout) InstanceMetadata(id string) string {
	return filepath.Join(p.InstanceDir(id), "metadata.json")
}

func (p Layout) InstancePID(id string) string {
	return filepath.Join(p.InstanceDir(id), "vmm.pid")
}

func (p Layout) InstanceOverlay(id string) string {
	return filepath.Join(p.InstanceDir(id), "overlay.raw")
}

func (p Layout) InstanceDockerDisk(id string) string {
	return filepath.Join(p.InstanceDir(id), "docker.raw")
}

func (p Layout) InstanceConfigDisk(id string) string {
	return filepath.Join(p.InstanceDir(id), "config.ext4")
}

func (p Layout) InstanceLogsDir(id string) string {
	return filepath.Join(p.InstanceDir(id), "logs")
}

func (p Layout) InstanceAppLog(id string) string {
	return filepath.Join(p.InstanceLogsDir(id), "app.log")
}

func (p Layout) InstanceVMMLog(id string) string {
	return filepath.Join(p.InstanceLogsDir(id), "vmm.log")
}

func (p Layout) InstanceVMMDir(id string) string {
	return filepath.Join(p.InstanceDir(id), "vmm")
}

func (p Layout) InstanceVMMEvents(id string) string {
	return filepath.Join(p.InstanceVMMDir(id), "events.json")
}

func (p Layout) InstanceJailRoot(id string) string {
	return filepath.Join(p.InstanceDir(id), "jail")
}

func (p Layout) InstanceAPISocket(id string) string {
	return filepath.Join(p.InstanceVMMDir(id), "ch.sock")
}

func (p Layout) InstanceVsock(id string) string {
	return filepath.Join(p.InstanceVMMDir(id), "v.sock")
}

func (p Layout) InstanceSnapshotsDir(id string) string {
	return filepath.Join(p.InstanceDir(id), snapshotsDirName)
}

func (p Layout) InstanceLatestSnapshot(id string) string {
	return filepath.Join(p.InstanceSnapshotsDir(id), "latest")
}

func (p Layout) InstanceStagedSnapshot(id string) string {
	return filepath.Join(p.InstanceSnapshotsDir(id), StagedSnapshotName)
}

func (p Layout) InstanceDiscardedSnapshot(id, token string) string {
	return filepath.Join(p.InstanceSnapshotsDir(id), DiscardedSnapshotPrefix+token)
}

func (p Layout) SnapshotsDir() string {
	return filepath.Join(p.dataDir, snapshotsDirName)
}

func (p Layout) SnapshotDir(id string) string {
	return filepath.Join(p.SnapshotsDir(), id)
}

func (p Layout) SnapshotMetadata(id string) string {
	return filepath.Join(p.SnapshotDir(id), "metadata.json")
}

func (p Layout) SnapshotPayloadDir(id string) string {
	return filepath.Join(p.SnapshotDir(id), "payload")
}

func (p Layout) SystemIsolation() string {
	return filepath.Join(p.SystemDir(), "isolation")
}

func (p Layout) SystemSandboxRoots() string {
	return filepath.Join(p.SystemDir(), "sandbox-roots")
}
