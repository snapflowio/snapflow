#!/usr/bin/env sh
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -eu

usage() {
	echo "usage: $0 --latest-edition | <output.mmdb> [edition]" >&2
	exit 2
}

download_base=https://download.db-ip.com/free/dbip-city-lite

edition_url() {
	echo "$download_base-$1.mmdb.gz"
}

latest_edition() {
	year=$(date -u +%Y)
	month=$(date -u +%m)
	previous_year=$year
	previous_month=$((${month#0} - 1))
	if [ "$previous_month" -eq 0 ]; then
		previous_month=12
		previous_year=$((year - 1))
	fi
	previous=$(printf '%04d-%02d' "$previous_year" "$previous_month")
	for candidate in "$year-$month" "$previous"; do
		if wget -q --spider "$(edition_url "$candidate")"; then
			echo "$candidate"
			return
		fi
	done
	echo "DB-IP City Lite is published for neither $year-$month nor $previous" >&2
	return 1
}

if [ "$#" -eq 1 ] && [ "$1" = --latest-edition ]; then
	latest_edition
	exit
fi
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
	usage
fi

output=$1
edition=${2:-$(latest_edition)}

mkdir -p "$(dirname "$output")"
partial="$output.partial"
trap 'rm -f "$partial" "$partial.gz"' EXIT

if ! wget -q -O "$partial.gz" "$(edition_url "$edition")"; then
	echo "could not download DB-IP City Lite $edition" >&2
	exit 1
fi
gunzip -f "$partial.gz"
mv "$partial" "$output"
echo "DB-IP City Lite $edition saved to $output"
