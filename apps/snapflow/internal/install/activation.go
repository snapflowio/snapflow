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
	"os"
	"path/filepath"
	"time"

	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

type RollbackReason int

const (
	RollbackUpdateInterrupted RollbackReason = iota
	RollbackReleaseFailed
)

func (manager *Manager) activate(ctx context.Context, current ReleaseState, record ReleaseRecord) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	current.Update = UpdateAttempt{Phase: UpdatePhaseActivating, Candidate: &record, UpdatedAt: record.InstalledAt}
	if err := manager.save(current); err != nil {
		return err
	}
	if err := manager.tree().Activate(record.Digest); err != nil {
		return err
	}
	if err := manager.linkCommand(); err != nil {
		return err
	}
	current.promote(record)
	return manager.save(current)
}

func (manager *Manager) Rollback(ctx context.Context, reason RollbackReason) error {
	return manager.exclusive(func() error {
		return manager.rollback(ctx, reason)
	})
}

func (manager *Manager) rollback(ctx context.Context, reason RollbackReason) error {
	current, err := manager.load()
	if err != nil {
		return err
	}
	if current.Previous == nil {
		return errors.New("no previously verified Snapflow release is retained")
	}
	directory, err := manager.tree().Directory(current.Previous.Digest)
	if err != nil {
		return err
	}
	previousRelease, err := release.LoadVerified(directory, manager.cfg.RequireRoot)
	if err != nil {
		return fmt.Errorf("verify rollback release: %w", err)
	}
	if err := manager.requireCompatibleGuest(current.Active, previousRelease.Manifest); err != nil {
		return err
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	if err := manager.tree().Activate(current.Previous.Digest); err != nil {
		return err
	}
	current.Active, current.Previous = current.Previous, current.Active
	if reason == RollbackReleaseFailed {
		current.Rejected = current.Previous
	}
	current.Update = UpdateAttempt{Phase: UpdatePhaseFailed, LastFailure: rolledBackFailure, UpdatedAt: time.Now().UTC()}
	return manager.save(current)
}

func (manager *Manager) requireCompatibleGuest(active *ReleaseRecord, target release.Manifest) error {
	changed, err := manager.guestProtocolChanged(active, target)
	if err != nil {
		return err
	}
	if changed {
		return errors.New("rollback release uses an incompatible guest control protocol")
	}
	return nil
}

func (manager *Manager) guestProtocolChanged(active *ReleaseRecord, target release.Manifest) (bool, error) {
	if active == nil {
		return false, nil
	}
	activeManifest, err := manager.manifest(active.Digest)
	if err != nil {
		return false, err
	}
	return activeManifest.Guest.ControlProtocolVersion != target.Guest.ControlProtocolVersion, nil
}

func (manager *Manager) linkCommand() error {
	if manager.cfg.CommandLink == "" {
		return nil
	}
	target := filepath.Join(manager.cfg.InstallationRoot, release.CurrentLinkName, filepath.FromSlash(release.CommandPath()))
	if current, err := os.Readlink(manager.cfg.CommandLink); err == nil && current == target {
		return nil
	}
	if err := replaceLink(filepath.Dir(manager.cfg.CommandLink), filepath.Base(manager.cfg.CommandLink), target); err != nil {
		return fmt.Errorf("install Snapflow command link: %w", err)
	}
	return nil
}

func (manager *Manager) tree() ReleaseTree {
	return NewReleaseTree(manager.cfg.InstallationRoot)
}
