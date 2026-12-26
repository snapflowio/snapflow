// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type ImageSource interface {
	Ensure(ctx context.Context, ref string) (release func(), err error)
}

type Images interface {
	ImageSource
	Apply(revision int64, images []apiclient.DesiredImage)
}

func podImages(spec *apiclient.WorkloadSpec) []string {
	if spec.Pod == nil {
		return nil
	}
	refs := make([]string, 0, len(spec.Pod.Containers)+1)
	for _, container := range spec.Pod.Containers {
		refs = append(refs, container.Image)
	}
	if spec.Pod.FilesImage != nil {
		refs = append(refs, *spec.Pod.FilesImage)
	}
	return refs
}
