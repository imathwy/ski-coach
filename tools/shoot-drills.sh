#!/usr/bin/env bash
# 用法：tools/shoot-drills.sh 输出目录 视角JSON 练习id...   每三个练习拼一张，并行拍
set -euo pipefail
out=$1; views=$2; shift 2
mkdir -p "$out"
args=(); i=0
while [ $# -gt 0 ]; do
  group=("${@:1:3}"); shift $(( $# < 3 ? $# : 3 ))
  json="["; sep=""
  for id in "${group[@]}"; do
    json+="$sep{\"drill\":\"$id\",\"title\":\"$id\",\"phases\":${PHASES:-[0.02,0.12,0.25,0.38,0.52]},\"views\":$views,\"w\":${W:-260},\"h\":${W:-260}${EXTRA:-}}"; sep=","
  done
  json+="]"
  i=$((i+1)); args+=("$out/$i.png" "$json")
done
timeout 110 node "$(dirname "$0")/shoot.mjs" "${args[@]}"
