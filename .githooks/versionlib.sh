#!/bin/sh
VERSION_FILE=VERSION
PLAIN_RE='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
PREFIX_RE='^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)([+-][0-9]{6}[0-9a-z])? '
BUILD_RE='^Alfazen-Build:[[:space:]]*v[0-9]+\.[0-9]+\.[0-9]+\+([0-9]{6})([0-9a-z])[[:space:]]*$'

die() { echo "versioning-prefixed: $*" >&2; exit 1; }
utc_yymmdd() { TZ=UTC LC_ALL=C date -u +%y%m%d; }

read_plain_version() {
  [ -f "$VERSION_FILE" ] || die "root $VERSION_FILE file is missing"
  ver=$(tr -d '\r\n\t ' < "$VERSION_FILE")
  printf '%s' "$ver" | grep -Eq "$PLAIN_RE" || die "malformed VERSION '$ver' (expected m.n.p)"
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
    feat:*|feat\(*\):*)      echo "patch" ;;
    fix:*|fix\(*\):*|perf:*|perf\(*\):*) echo "patch" ;;
    *)                       echo "none" ;;
  esac
}

increment_patch() {
  ver=$1
  m=$(printf '%s' "$ver" | cut -d. -f1)
  n=$(printf '%s' "$ver" | cut -d. -f2)
  p=$(printf '%s' "$ver" | cut -d. -f3)
  printf '%s.%s.%s\n' "$m" "$n" "$((p + 1))"
}

next_daily_counter() {
  today=$1
  last=$(git log --format='%(trailers:key=Alfazen-Build,valueonly)' -n 50 2>/dev/null \
    | sed -n "s/^v[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*+${today}\([0-9a-z]\).*/\1/p" \
    | head -n 1)
  if [ -z "$last" ]; then
    printf '1\n'
    return 0
  fi
  case "$last" in
    [1-8]) printf '%s\n' "$((last + 1))" ;;
    9)     printf 'a\n' ;;
    [a-y]) printf '%s\n' "$(printf '%s' "$last" | tr 'a-y' 'b-z')" ;;
    z)     die "daily build counter exhausted for $today" ;;
    *)     die "invalid daily build counter '$last'" ;;
  esac
}
