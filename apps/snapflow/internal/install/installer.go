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
	"strings"

	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

type Candidate struct {
	InstallationRequest
}

func Download(ctx context.Context, profile config.Profile, channel updates.Channel) (Candidate, error) {
	source, err := profile.UpdateConfig(nil)
	if err != nil {
		return Candidate{}, err
	}
	client, err := updates.NewClient(source)
	if err != nil {
		return Candidate{}, err
	}
	selected, err := client.Resolve(ctx, updates.ProductRuntime, channel)
	if err != nil {
		return Candidate{}, err
	}
	bundlePath, err := client.Download(ctx, selected)
	if err != nil {
		return Candidate{}, err
	}
	return Candidate{InstallationRequest{
		BundlePath: bundlePath, Channel: channel, Digest: selected.SHA256, Version: selected.Version,
	}}, nil
}

func (candidate Candidate) Cleanup() error {
	path := strings.TrimSpace(candidate.BundlePath)
	if path == "" {
		return nil
	}
	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove verified Snapflow release download: %w", err)
	}
	return nil
}

func Stage(profile config.Profile, candidate Candidate) (ReleaseRecord, error) {
	manager, err := New(ProfileConfig(profile))
	if err != nil {
		return ReleaseRecord{}, fmt.Errorf("initialize Snapflow release manager: %w", err)
	}
	return manager.StageBundle(candidate.InstallationRequest)
}

func Activate(ctx context.Context, profile config.Profile, record ReleaseRecord) error {
	manager, err := New(ProfileConfig(profile))
	if err != nil {
		return fmt.Errorf("initialize Snapflow release manager: %w", err)
	}
	return manager.ActivateStaged(ctx, record)
}

func Install(ctx context.Context, profile config.Profile, channel updates.Channel) (record ReleaseRecord, resultErr error) {
	candidate, err := Download(ctx, profile, channel)
	if err != nil {
		return ReleaseRecord{}, err
	}
	defer func() {
		resultErr = errors.Join(resultErr, candidate.Cleanup())
	}()
	return installCandidate(ctx, profile, candidate)
}

func installCandidate(ctx context.Context, profile config.Profile, candidate Candidate) (ReleaseRecord, error) {
	record, err := Stage(profile, candidate)
	if err != nil {
		return ReleaseRecord{}, err
	}
	if err := Activate(ctx, profile, record); err != nil {
		return ReleaseRecord{}, err
	}
	return record, RecordUpdate(profile, UpdatePhaseReady, nil, "")
}

func InstallLocal(ctx context.Context, profile config.Profile, bundlePath string) (ReleaseRecord, error) {
	if profile.Name != config.Development {
		return ReleaseRecord{}, errors.New("only the development profile installs a local Snapflow bundle")
	}
	bundlePath = filepath.Clean(strings.TrimSpace(bundlePath))
	bundleDigest, err := fileDigest(bundlePath)
	if err != nil {
		return ReleaseRecord{}, err
	}
	return installCandidate(ctx, profile, Candidate{InstallationRequest{
		BundlePath: bundlePath, Channel: profile.Channel, Digest: bundleDigest,
	}})
}

func fileDigest(path string) (bundleDigest string, resultErr error) {
	file, err := os.Open(path)
	if err != nil {
		return "", fmt.Errorf("open the local Snapflow bundle: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, file.Close()) }()
	computed, err := digest.SHA256.FromReader(file)
	if err != nil {
		return "", fmt.Errorf("hash the local Snapflow bundle: %w", err)
	}
	return computed.String(), nil
}
