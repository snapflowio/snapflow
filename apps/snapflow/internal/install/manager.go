// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package install

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/common-go/pkg/elevation"
	"github.com/snapflowio/common-go/pkg/processlock"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

type Manager struct {
	cfg Config
}

type InstallationRequest struct {
	BundlePath string
	Channel    updates.Channel
	Digest     string
	Version    string
}

func New(cfg Config) (*Manager, error) {
	validated, err := cfg.validate()
	if err != nil {
		return nil, err
	}
	if validated.RequireRoot && !elevation.Active() {
		return nil, errors.New("the Snapflow release management must run " + elevation.Requirement)
	}
	return &Manager{cfg: validated}, nil
}

func (manager *Manager) StageBundle(request InstallationRequest) (ReleaseRecord, error) {
	var record ReleaseRecord
	err := manager.locked(func() error {
		staged, err := manager.stageBundle(request)
		record = staged
		return err
	})
	return record, err
}

func (manager *Manager) stageBundle(request InstallationRequest) (ReleaseRecord, error) {
	current, err := manager.load()
	if err != nil {
		return ReleaseRecord{}, err
	}
	bundleDigest, err := release.ParseSHA256(strings.TrimSpace(request.Digest))
	if err != nil {
		return ReleaseRecord{}, fmt.Errorf("bundle digest must be a valid SHA-256 identity: %w", err)
	}
	if recorded(current.Active, bundleDigest.String()) && manager.intact(bundleDigest.String()) {
		return *current.Active, nil
	}
	manifest, err := manager.place(current, request, bundleDigest)
	if err != nil {
		return ReleaseRecord{}, err
	}
	return ReleaseRecord{
		Digest: bundleDigest.String(), Channel: request.Channel, Version: manifest.Version, InstalledAt: time.Now().UTC(),
	}, nil
}

func (manager *Manager) ActivateStaged(ctx context.Context, record ReleaseRecord) error {
	return manager.exclusive(func() error {
		current, err := manager.load()
		if err != nil {
			return err
		}
		if recorded(current.Active, record.Digest) {
			return nil
		}
		if err := current.admit(record.Version, InstallationRequest{Version: record.Version}, record.Digest); err != nil {
			return err
		}
		return manager.activate(ctx, current, record)
	})
}

func (manager *Manager) place(
	current ReleaseState,
	request InstallationRequest,
	bundleDigest digest.Digest,
) (release.Manifest, error) {
	tree := manager.tree()
	present, err := tree.Present(bundleDigest.String())
	if err != nil {
		return release.Manifest{}, err
	}
	if !present {
		return manager.stage(current, request, bundleDigest.String())
	}
	directory, err := tree.Directory(bundleDigest.String())
	if err != nil {
		return release.Manifest{}, err
	}
	verified, err := release.LoadVerified(directory, manager.cfg.RequireRoot)
	if err != nil {
		if err := release.Discard(directory); err != nil {
			return release.Manifest{}, fmt.Errorf("remove a damaged Snapflow release: %w", err)
		}
		return manager.stage(current, request, bundleDigest.String())
	}
	return verified.Manifest, current.admit(verified.Manifest.Version, request, bundleDigest.String())
}

func (manager *Manager) intact(bundleDigest string) bool {
	directory, err := manager.tree().Directory(bundleDigest)
	if err != nil {
		return false
	}
	_, err = release.LoadVerified(directory, manager.cfg.RequireRoot)
	return err == nil
}

func (manager *Manager) Verify() (release.VerifiedRelease, error) {
	return release.LoadActive(manager.cfg.InstallationRoot, manager.cfg.RequireRoot)
}

func (manager *Manager) locked(action func() error) (resultErr error) {
	lock, err := processlock.Acquire(manager.cfg.RuntimeRoot, managementLockName)
	if err != nil {
		return err
	}
	defer func() {
		if closeErr := lock.Close(); closeErr != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("release management lock: %w", closeErr))
		}
	}()
	return action()
}

func (manager *Manager) exclusive(action func() error) error {
	return manager.locked(func() error {
		if err := manager.requireMachineStopped(); err != nil {
			return err
		}
		return action()
	})
}

func (manager *Manager) requireMachineStopped() error {
	lease, err := processlock.Acquire(manager.cfg.RuntimeRoot, daemonLockName)
	if errors.Is(err, processlock.ErrHeld) {
		return errors.New("machine is active; drain and stop it before changing releases")
	}
	if err != nil {
		return fmt.Errorf("inspect machine activity: %w", err)
	}
	return lease.Close()
}
