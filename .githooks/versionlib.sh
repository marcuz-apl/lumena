#!/bin/sh
VERSION_FILE=VERSION
PLAIN_RE='^(0|[1-9][0-9]*)\.[0-9]\.[0-9]$'

die() { echo "versioning-prefixed: $*" >&2; exit 1; }

read_plain_version() {
  [ -f "$VERSION_FILE" ] || die "root $VERSION_FILE file is missing"
  ver=$(tr -d '\r\n\t ' < "$VERSION_FILE")
  printf '%s' "$ver" | grep -Eq "$PLAIN_RE" || die "malformed VERSION '$ver' (expected m.n.p with 1-digit n,p in 0-9)"
  printf '%s\n' "$ver"
}

read_head_version() {
  raw=$(git show "HEAD:$VERSION_FILE" 2>/dev/null || true)
  ver=$(printf '%s' "$raw" | tr -d '\r\n\t ')
  if [ -n "$ver" ]; then
    printf '%s\n' "$ver"
  fi
}

strip_prefix() {
  printf '%s\n' "$1" | sed -E 's/^v[0-9]+\.[0-9]+\.[0-9]+([+-][0-9]{6}[0-9a-z])? //'
}

detect_bump_type() {
  subj=$(strip_prefix "$1")
  case "$subj" in
    feat:*|feat\(*\):*|feat!:*|feat\(*\)!:*) echo "patch" ;;
    fix:*|fix\(*\):*|fix!:*|fix\(*\)!:*)    echo "patch" ;;
    *)                                      echo "none" ;;
  esac
}

increment_patch() {
  ver=$1
  m=$(printf '%s' "$ver" | cut -d. -f1)
  n=$(printf '%s' "$ver" | cut -d. -f2)
  p=$(printf '%s' "$ver" | cut -d. -f3)
  p=$((p + 1))
  if [ "$p" -gt 9 ]; then
    p=0
    n=$((n + 1))
  fi
  if [ "$n" -gt 9 ]; then
    n=0
    m=$((m + 1))
  fi
  printf '%s.%s.%s\n' "$m" "$n" "$p"
}
