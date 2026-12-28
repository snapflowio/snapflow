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
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

const (
	stateFileName      = "release-state.json"
	maximumStateBytes  = 64 * 1024
	stateFileMode      = 0o600
	stateDirectoryMode = 0o700
)

type ReleaseRecord struct {
	Digest      string          `json:"digest"`
	Channel     updates.Channel `json:"channel"`
	Version     string          `json:"version"`
	InstalledAt time.Time       `json:"installedAt"`
}

type ReleaseState struct {
	Active         *ReleaseRecord `json:"active,omitempty"`
	Previous       *ReleaseRecord `json:"previous,omitempty"`
	Rejected       *ReleaseRecord `json:"rejected,omitempty"`
	HighestVersion string         `json:"highestVersion,omitempty"`
	Update         UpdateAttempt  `json:"update"`
}

func InspectState(profile config.Profile) (ReleaseState, error) {
	cfg, err := ProfileConfig(profile).validate()
	if err != nil {
		return ReleaseState{}, err
	}
	return (&Manager{cfg: cfg}).load()
}

func (manager *Manager) load() (ReleaseState, error) {
	var current ReleaseState
	if _, err := state.ReadJSONFile(manager.statePath(), maximumStateBytes, &current); err != nil {
		return ReleaseState{}, fmt.Errorf("load Snapflow release state: %w", err)
	}
	linked, err := manager.tree().Linked()
	if err != nil {
		return ReleaseState{}, err
	}
	return manager.follow(current, linked)
}

func (manager *Manager) save(current ReleaseState) error {
	if err := state.WriteJSONFile(manager.statePath(), current, stateDirectoryMode, stateFileMode); err != nil {
		return fmt.Errorf("save Snapflow release state: %w", err)
	}
	return nil
}

func (current ReleaseState) Rejects(bundleDigest string) bool {
	return recorded(current.Rejected, bundleDigest)
}

func (manager *Manager) statePath() string {
	return filepath.Join(manager.cfg.StateRoot, stateFileName)
}

func (manager *Manager) follow(current ReleaseState, linked string) (ReleaseState, error) {
	switch {
	case linked == "" && current.Active == nil, recorded(current.Active, linked):
		return current, nil
	case linked == "":
		return ReleaseState{}, errors.New("the Snapflow release state records an active release but none is linked")
	case recorded(current.Update.Candidate, linked):
		current.promote(*current.Update.Candidate)
	case recorded(current.Previous, linked):
		current.Active, current.Previous = current.Previous, current.Active
	default:
		manifest, err := manager.manifest(linked)
		if err != nil {
			return ReleaseState{}, err
		}
		current.promote(ReleaseRecord{
			Digest: linked, Channel: manager.cfg.Channel, Version: manifest.Version, InstalledAt: time.Now().UTC(),
		})
	}
	return current, nil
}

func (current *ReleaseState) promote(record ReleaseRecord) {
	if current.Active != nil && current.Active.Digest != record.Digest {
		current.Previous = current.Active
	}
	current.Active = &record
	current.Rejected = nil
	current.Update.Candidate = nil
	current.raiseHighest(record.Version)
}

func (current *ReleaseState) raiseHighest(version string) {
	if current.HighestVersion == "" || updates.CompareVersions(version, current.HighestVersion) > 0 {
		current.HighestVersion = version
	}
}

func (manager *Manager) manifest(bundleDigest string) (release.Manifest, error) {
	directory, err := manager.tree().Directory(bundleDigest)
	if err != nil {
		return release.Manifest{}, err
	}
	encoded, err := os.ReadFile(filepath.Join(directory, release.ManifestFileName))
	if err != nil {
		return release.Manifest{}, fmt.Errorf("read Snapflow release manifest: %w", err)
	}
	return release.Decode(encoded)
}

func (current ReleaseState) admit(version string, request InstallationRequest, bundleDigest string) error {
	if request.Version != "" && version != request.Version {
		return errors.New("the Snapflow release manifest does not match the signed channel version")
	}
	if current.HighestVersion == "" {
		return nil
	}
	switch comparison := updates.CompareVersions(version, current.HighestVersion); {
	case comparison < 0:
		return fmt.Errorf("the Snapflow release %s is older than trusted release %s", version, current.HighestVersion)
	case comparison == 0 && !recorded(current.Active, bundleDigest) && !recorded(current.Previous, bundleDigest):
		return fmt.Errorf("a different Snapflow release %s was already trusted", version)
	default:
		return nil
	}
}

func recorded(record *ReleaseRecord, bundleDigest string) bool {
	return record != nil && record.Digest == bundleDigest
}
