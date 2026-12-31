// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package edge

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

const maximumStateBytes = 64 * 1024

type installedRelease struct {
	Active   install.ReleaseRecord  `json:"active"`
	Previous *install.ReleaseRecord `json:"previous,omitempty"`
	Rejected *install.ReleaseRecord `json:"rejected,omitempty"`
}

func releases() install.ReleaseTree {
	return install.NewReleaseTree(installationRoot)
}

func statePath() string {
	return path.Join(installationRoot, stateFileName)
}

func readState() (installedRelease, error) {
	var current installedRelease
	found, err := state.ReadJSONFile(statePath(), maximumStateBytes, &current)
	if err != nil {
		return installedRelease{}, fmt.Errorf("read the installed edge release: %w", err)
	}
	if !found {
		return installedRelease{}, errors.New("the edge is not installed")
	}
	return current, nil
}

func writeState(current installedRelease) error {
	if err := state.WriteJSONFile(statePath(), current, directoryMode, stateFileMode); err != nil {
		return fmt.Errorf("save the installed edge release: %w", err)
	}
	return nil
}

func stage(
	ctx context.Context,
	client *updates.Client,
	channel updates.Channel,
	selected updates.ChannelRelease,
) (record install.ReleaseRecord, resultErr error) {
	record = install.ReleaseRecord{
		Digest: selected.SHA256, Channel: channel, Version: selected.Version, InstalledAt: time.Now().UTC(),
	}
	tree := releases()
	present, err := tree.Present(record.Digest)
	if err != nil || present {
		return record, err
	}
	downloaded, err := client.Download(ctx, selected, io.Discard)
	if err != nil {
		return install.ReleaseRecord{}, err
	}
	defer func() { resultErr = errors.Join(resultErr, downloaded.Close()) }()
	if err := tree.Stage(record.Digest, func(staging string) error {
		return extractBinary(downloaded.Path, path.Join(staging, updates.EdgeBinaryName))
	}); err != nil {
		return install.ReleaseRecord{}, err
	}
	return record, nil
}

func extractBinary(bundlePath, destination string) (resultErr error) {
	bundle, err := os.Open(bundlePath)
	if err != nil {
		return fmt.Errorf("open the edge bundle: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, bundle.Close()) }()
	binary, err := os.OpenFile(destination, os.O_CREATE|os.O_EXCL|os.O_WRONLY, binaryMode)
	if err != nil {
		return fmt.Errorf("create the edge binary: %w", err)
	}
	return errors.Join(updates.ExtractEdgeBinary(bundle, binary), binary.Sync(), binary.Close())
}
