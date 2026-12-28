// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package install

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

func (manager *Manager) stage(
	current ReleaseState,
	request InstallationRequest,
	bundleDigest string,
) (release.Manifest, error) {
	var manifest release.Manifest
	err := manager.tree().Stage(bundleDigest, func(staging string) error {
		extracted, err := extract(request.BundlePath, staging)
		if err != nil {
			return err
		}
		if err := current.admit(extracted.Version, request, bundleDigest); err != nil {
			return err
		}
		manifest = extracted
		return manager.secureRelease(staging)
	})
	if err != nil {
		return release.Manifest{}, err
	}
	return manifest, nil
}

func extract(bundlePath, destination string) (release.Manifest, error) {
	bundle, err := os.Open(filepath.Clean(bundlePath))
	if err != nil {
		return release.Manifest{}, fmt.Errorf("open authorized Snapflow bundle: %w", err)
	}
	verified, extractErr := release.ExtractBundle(bundle, destination)
	if err := errors.Join(extractErr, bundle.Close()); err != nil {
		return release.Manifest{}, fmt.Errorf("extract authorized Snapflow bundle: %w", err)
	}
	return verified.Manifest, nil
}

func (manager *Manager) secureRelease(root string) error {
	return filepath.Walk(root, func(path string, info os.FileInfo, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if manager.cfg.RequireRoot {
			if err := trustedpath.Own(path); err != nil {
				return fmt.Errorf("set release ownership for %q: %w", path, err)
			}
		}
		if !info.IsDir() {
			return nil
		}
		if err := os.Chmod(path, releaseDirectoryMode); err != nil {
			return fmt.Errorf("set release directory mode for %q: %w", path, err)
		}
		return atomicfile.SyncDirectory(path)
	})
}
