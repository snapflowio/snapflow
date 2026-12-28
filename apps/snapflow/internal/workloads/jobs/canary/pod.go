// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package canary

import "github.com/snapflowio/snapflow/libs/api-client-go/apiclient"

const containerName = "sandbox"

func PodSource() apiclient.WorkloadSource {
	return apiclient.WorkloadSource{Pod: &apiclient.WorkloadPodSource{}}
}

func Pod(image, user string, entrypoint []string) *apiclient.WorkloadPod {
	return &apiclient.WorkloadPod{Containers: []apiclient.WorkloadContainer{{
		Name: containerName, Image: image, User: &user, Entrypoint: &entrypoint,
		Privileged: new(true), Init: new(true),
	}}}
}

func NoRestart() apiclient.WorkloadRestart {
	return apiclient.WorkloadRestart{
		Policy: apiclient.ContainerRestartPolicyKindNever,
	}
}
