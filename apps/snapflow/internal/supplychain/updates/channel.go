// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"errors"
	"fmt"
	"strings"

	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"golang.org/x/mod/semver"
)

const (
	StableChannel Channel = "stable"
	BetaChannel   Channel = "beta"
)

type Channel string

type ChannelRelease struct {
	Channel      Channel
	Product      Product
	Architecture string
	Version      string
	SHA256       string
	Length       int64
}

func ParseChannel(value string) (Channel, error) {
	switch Channel(strings.TrimSpace(value)) {
	case StableChannel:
		return StableChannel, nil
	case BetaChannel:
		return BetaChannel, nil
	default:
		return "", errors.New("channel must be stable or beta")
	}
}

func CompareVersions(left, right string) int {
	return semver.Compare("v"+left, "v"+right)
}

func (selected ChannelRelease) AssetName() string {
	return selected.Product.assetName(selected.Version, selected.Architecture)
}

func (selected ChannelRelease) validate() error {
	switch {
	case selected.Channel != StableChannel && selected.Channel != BetaChannel:
		return errors.New("release channel must be stable or beta")
	case selected.Product != ProductRuntime && selected.Product != ProductEdge:
		return errors.New("release product must be runtime or edge")
	case !supportedArchitecture(selected.Architecture):
		return fmt.Errorf("release architecture %q is not supported", selected.Architecture)
	case !releaseVersion(selected.Version):
		return fmt.Errorf("release version %q is not a semantic version", selected.Version)
	case !release.ValidSHA256(selected.SHA256):
		return errors.New("release has an invalid SHA-256 digest")
	case selected.Length <= 0 || selected.Length > selected.Product.maximumBundleBytes():
		return errors.New("release asset has an invalid length")
	default:
		return nil
	}
}

func releaseVersion(version string) bool {
	canonical := "v" + version
	return semver.IsValid(canonical) && semver.Canonical(canonical) == canonical
}
