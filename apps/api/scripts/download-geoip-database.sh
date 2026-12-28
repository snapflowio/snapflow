#!/usr/bin/env sh
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -eu

output="${1:?usage: $0 <output.mmdb>}"

download_base=https://download.db-ip.com/free/dbip-city-lite

year=$(date -u +%Y)
month=$(date -u +%m)
previous_year=$year
previous_month=$((${month#0} - 1))
if [ "$previous_month" -eq 0 ]; then
	previous_month=12
	previous_year=$((year - 1))
fi
previous=$(printf '%04d-%02d' "$previous_year" "$previous_month")

mkdir -p "$(dirname "$output")"
partial="$output.partial"
trap 'rm -f "$partial" "$partial.gz"' EXIT

for edition in "$year-$month" "$previous"; do
	if wget -q -O "$partial.gz" "$download_base-$edition.mmdb.gz"; then
		gunzip -f "$partial.gz"
		mv "$partial" "$output"
		echo "DB-IP City Lite $edition saved to $output"
		exit
	fi
done
echo "could not download DB-IP City Lite $year-$month or $previous" >&2
exit 1
