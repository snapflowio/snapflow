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
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

type Candidate struct {
	InstallationRequest
	download updates.Download
}

func Resolve(ctx context.Context, profile config.Profile, channel updates.Channel) (updates.ChannelRelease, error) {
	client, err := releaseClient(profile)
	if err != nil {
		return updates.ChannelRelease{}, err
	}
	return client.Resolve(ctx, updates.ProductRuntime, channel)
}

func LatestVersion(ctx context.Context, profile config.Profile, channel updates.Channel) (string, error) {
	client, err := releaseClient(profile)
	if err != nil {
		return "", err
	}
	return client.LatestVersion(ctx, channel)
}

func Download(
	ctx context.Context, profile config.Profile, selected updates.ChannelRelease, received io.Writer,
) (Candidate, error) {
	if selected.Product != updates.ProductRuntime {
		return Candidate{}, fmt.Errorf("the selected %s release is not a Snapflow runtime release", selected.Product)
	}
	client, err := releaseClient(profile)
	if err != nil {
		return Candidate{}, err
	}
	download, err := client.Download(ctx, selected, received)
	if err != nil {
		return Candidate{}, err
	}
	return Candidate{InstallationRequest: InstallationRequest{
		BundlePath: download.Path, Channel: selected.Channel, Digest: selected.SHA256, Version: selected.Version,
	}, download: download}, nil
}

func releaseClient(profile config.Profile) (*updates.Client, error) {
	source, err := profile.UpdateConfig(nil)
	if err != nil {
		return nil, err
	}
	return updates.NewClient(source)
}

func (candidate Candidate) Cleanup() error {
	return candidate.download.Close()
}

func Stage(profile config.Profile, candidate Candidate) (ReleaseRecord, error) {
	manager, err := New(ProfileConfig(profile))
	if err != nil {
		return ReleaseRecord{}, fmt.Errorf("initialize Snapflow release manager: %w", err)
	}
	return manager.StageBundle(candidate.InstallationRequest)
}

func StagedCommand(profile config.Profile, record ReleaseRecord) (string, error) {
	directory, err := NewReleaseTree(profile.InstallationRoot).Directory(record.Digest)
	if err != nil {
		return "", err
	}
	return filepath.Join(directory, filepath.FromSlash(release.CommandPath())), nil
}

func Activate(ctx context.Context, profile config.Profile, record ReleaseRecord) error {
	manager, err := New(ProfileConfig(profile))
	if err != nil {
		return fmt.Errorf("initialize Snapflow release manager: %w", err)
	}
	return manager.ActivateStaged(ctx, record)
}

func Install(ctx context.Context, profile config.Profile, channel updates.Channel) (record ReleaseRecord, resultErr error) {
	selected, err := Resolve(ctx, profile, channel)
	if err != nil {
		return ReleaseRecord{}, err
	}
	candidate, err := Download(ctx, profile, selected, io.Discard)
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

func Local(ctx context.Context, profile config.Profile, bundlePath string) (ReleaseRecord, error) {
	if profile.Name != deployment.Development {
		return ReleaseRecord{}, errors.New("only the development profile installs a local Snapflow bundle")
	}
	bundlePath = filepath.Clean(strings.TrimSpace(bundlePath))
	bundleDigest, err := fileDigest(bundlePath)
	if err != nil {
		return ReleaseRecord{}, err
	}
	return installCandidate(ctx, profile, Candidate{InstallationRequest: InstallationRequest{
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
