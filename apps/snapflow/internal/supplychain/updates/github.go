// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"net/url"
	"strconv"
	"strings"
)

const (
	ReleaseRepository = "snapflowio/snapflow"

	githubAPIOrigin         = "https://api.github.com"
	githubOrigin            = "https://github.com"
	githubAPIVersion        = "2022-11-28"
	githubJSONMediaType     = "application/vnd.github+json"
	releaseListPageSize     = 100
	maximumReleaseListBytes = 8 * 1024 * 1024
	releaseTagPrefix        = "v"
)

type githubRelease struct {
	TagName    string        `json:"tag_name"`
	Draft      bool          `json:"draft"`
	Prerelease bool          `json:"prerelease"`
	Assets     []githubAsset `json:"assets"`
}

type githubAsset struct {
	Name string `json:"name"`
	Size int64  `json:"size"`
}

func releaseListURL() string {
	listing := url.URL{
		Scheme: "https", Host: strings.TrimPrefix(githubAPIOrigin, "https://"),
		Path:     "/repos/" + ReleaseRepository + "/releases",
		RawQuery: url.Values{"per_page": {strconv.Itoa(releaseListPageSize)}}.Encode(),
	}
	return listing.String()
}

func releaseAssetURL(version, name string) (string, error) {
	return url.JoinPath(githubOrigin, ReleaseRepository, "releases", "download", releaseTagPrefix+version, name)
}

func selectRelease(releases []githubRelease, channel Channel) (githubRelease, string, bool) {
	var selected githubRelease
	selectedVersion := ""
	for _, candidate := range releases {
		if candidate.Draft || (channel == StableChannel && candidate.Prerelease) {
			continue
		}
		version, found := strings.CutPrefix(candidate.TagName, releaseTagPrefix)
		if !found || !releaseVersion(version) {
			continue
		}
		if selectedVersion == "" || CompareVersions(version, selectedVersion) > 0 {
			selected, selectedVersion = candidate, version
		}
	}
	return selected, selectedVersion, selectedVersion != ""
}

func (candidate githubRelease) assetSize(name string) (int64, bool) {
	for _, asset := range candidate.Assets {
		if asset.Name == name {
			return asset.Size, true
		}
	}
	return 0, false
}
