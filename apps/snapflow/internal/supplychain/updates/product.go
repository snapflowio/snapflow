// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"fmt"
	"runtime"

	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

type Product string

const (
	ProductRuntime Product = "runtime"
	ProductEdge    Product = "edge"

	EdgeBinaryName = "snapflow-edge"

	edgeBundleExtension       = ".tar.gz"
	runtimeDownloadPattern    = ".snapflow-runtime-*.tar.zst"
	edgeDownloadPattern       = "." + EdgeBinaryName + "-*" + edgeBundleExtension
	runtimeDownloadHeadroom   = 10 * 1024 * 1024 * 1024
	edgeDownloadHeadroom      = 256 * 1024 * 1024
	maximumRuntimeBundleBytes = 1024 * 1024 * 1024
	maximumEdgeBundleBytes    = 256 * 1024 * 1024
)

func (product Product) assetName(version, architecture string) string {
	if product == ProductEdge {
		return EdgeBundleFileName(version, architecture)
	}
	return release.BundleFileName(version, runtime.GOOS, architecture)
}

func (product Product) downloadPattern() string {
	if product == ProductEdge {
		return edgeDownloadPattern
	}
	return runtimeDownloadPattern
}

func (product Product) downloadHeadroom() uint64 {
	if product == ProductEdge {
		return edgeDownloadHeadroom
	}
	return runtimeDownloadHeadroom
}

func (product Product) maximumBundleBytes() int64 {
	if product == ProductEdge {
		return maximumEdgeBundleBytes
	}
	return maximumRuntimeBundleBytes
}

func EdgeBundleFileName(version, architecture string) string {
	return fmt.Sprintf("%s-%s-%s-%s%s", EdgeBinaryName, version, edgeOS, architecture, edgeBundleExtension)
}
