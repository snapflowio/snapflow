// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package install

func (manager *Manager) GarbageCollect(inUse []string) error {
	return manager.exclusive(func() error {
		current, err := manager.load()
		if err != nil {
			return err
		}
		var keep []string
		for _, record := range []*ReleaseRecord{current.Active, current.Previous} {
			if record != nil {
				keep = append(keep, record.Digest)
			}
		}
		return manager.tree().Prune(inUse, keep...)
	})
}
