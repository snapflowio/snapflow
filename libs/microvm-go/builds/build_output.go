// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package builds

import (
	"errors"
	"fmt"

	gcrlayout "github.com/google/go-containerregistry/pkg/v1/layout"
	"github.com/snapflowio/microvm-go/imagecache"
)

func imageFromOCILayout(dir string) (imagecache.Image, error) {
	path, err := gcrlayout.FromPath(dir)
	if err != nil {
		return nil, fmt.Errorf("open OCI output layout: %w", err)
	}
	index, err := path.ImageIndex()
	if err != nil {
		return nil, fmt.Errorf("read OCI output index: %w", err)
	}
	manifest, err := index.IndexManifest()
	if err != nil {
		return nil, fmt.Errorf("read OCI output manifest: %w", err)
	}
	if len(manifest.Manifests) == 0 {
		return nil, errors.New("buildkit OCI output did not contain an image manifest")
	}
	image, err := path.Image(manifest.Manifests[0].Digest)
	if err != nil {
		return nil, fmt.Errorf("load OCI output image: %w", err)
	}
	return image, nil
}
