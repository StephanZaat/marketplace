#!/usr/bin/env bash
# pg-major-upgrade.sh — move a Postgres data volume from one major to the next
# (default 18 -> 19) via pg_dump/pg_restore. Run BEFORE `docker compose up`.
#
#   scripts/pg-major-upgrade.sh <volume> [OLD=18] [NEW=19]
#
# The postgres:18+ images keep PGDATA at /var/lib/postgresql/<major>/docker, so
# the NEW cluster is created next to the OLD one in the same volume. A NEW
# container on a volume holding only OLD refuses to start ("there appears to be
# PostgreSQL data in /var/lib/postgresql/18/docker") and leaves an empty NEW/
# dir behind; this script fills NEW from OLD first.
#
# Credentials: POSTGRES_DB / POSTGRES_USER / POSTGRES_PASSWORD from the
# environment, else from $ENV_FILE (default ./.env), the same values the
# compose db service gets. Images: OLD_IMAGE / NEW_IMAGE (default
# postgres:<major>-alpine). Dumps: DUMP_DIR (default ~/pg-migration), kept.
# PGUP_KEEP_RUNNING: space-separated container names never stopped even when
# they depend on the db (e.g. a shared edge proxy serving other sites).
#
# No-op when: the volume or OLD/docker/PG_VERSION does not exist (fresh stack),
# or NEW/docker/PG_VERSION exists and either this script completed it (marker
# NEW/.pg-major-upgrade-done) or OLD is gone. A NEW cluster next to OLD without
# the marker (interrupted run, or a NEW container that already initdb'd an
# empty cluster) is refused: inspect it, then remove NEW/ to migrate again.
# Also refused: OLD started again after the upgrade (a rollback deploy took
# writes NEW lacks; the marker holds OLD's pg_control checksum).
#
# Steps: stop the containers using the volume (+ their compose dependents),
# dump OLD with a temporary OLD container, init NEW with a temporary NEW
# container, restore, compare exact row counts and extensions, stop cleanly.
# On any failure: temporary containers and NEW/ are removed, the stopped
# containers are started again (still on OLD), exit non-zero. On success the
# stopped db container (still OLD) is removed, so a reboot before compose up
# cannot bring OLD back. OLD/ is never touched (rollback: deploy the previous
# commit).
set -euo pipefail
umask 077  # the dump holds user data

VOL="${1:?usage: pg-major-upgrade.sh <volume> [old-major] [new-major]}"
OLD="${2:-${OLD:-18}}"
NEW="${3:-${NEW:-19}}"
OLD_IMAGE="${OLD_IMAGE:-postgres:${OLD}-alpine}"
NEW_IMAGE="${NEW_IMAGE:-postgres:${NEW}-alpine}"
DUMP_DIR="${DUMP_DIR:-$HOME/pg-migration}"
ENV_FILE="${ENV_FILE:-.env}"
OLD_TMP="pgup-${VOL}-${OLD}"
NEW_TMP="pgup-${VOL}-${NEW}"
MARKER="/v/${NEW}/.pg-major-upgrade-done"

log() { echo "[pg-major-upgrade] $(date -u +%H:%M:%S) $*"; }
die() { log "ERROR: $*"; exit 1; }

# Shell in a throwaway container with the volume at /v (no host access needed).
on_volume() {
  docker run --rm --network none -v "${VOL}:/v" --entrypoint sh "$OLD_IMAGE" -c "$1"
}

# Fill POSTGRES_* from $ENV_FILE when not in the environment (literal values,
# the file is not sourced).
load_credentials() {
  local key line
  for key in POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD; do
    [[ -n "${!key:-}" || ! -f "$ENV_FILE" ]] && continue
    line="$(grep -E "^${key}=" "$ENV_FILE" | tail -n1 || true)"
    [[ -n "$line" ]] && printf -v "$key" '%s' "${line#*=}"
  done
  : "${POSTGRES_DB:?POSTGRES_DB not set (env or $ENV_FILE)}"
  : "${POSTGRES_USER:?POSTGRES_USER not set (env or $ENV_FILE)}"
  : "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD not set (env or $ENV_FILE)}"
}

# --- Decide whether there is anything to do --------------------------------
# -v: the image's anonymous /var/lib/postgresql volume, else one leaks per run
cleanup_tmp() { docker rm -f -v "$OLD_TMP" "$NEW_TMP" >/dev/null 2>&1 || true; }
# Temp containers left by a killed run still hold the volume: remove them before
# looking at it (and before anyone follows a refusal's rm -rf instruction).
cleanup_tmp

if ! docker volume inspect "$VOL" >/dev/null 2>&1; then
  log "volume $VOL does not exist (fresh stack), nothing to do"; exit 0
fi
STATE="$(on_volume "
  [ -f /v/${OLD}/docker/PG_VERSION ] && echo old
  [ -f /v/${NEW}/docker/PG_VERSION ] && echo new
  [ -f ${MARKER} ] && echo marker
  [ -e /v/${NEW} ] && echo newdir
  true")"
has() { grep -qx "$1" <<<"$STATE"; }

if ! has old; then
  log "no ${OLD}/docker/PG_VERSION in $VOL (fresh or already pruned), nothing to do"; exit 0
fi
old_control_sum() { on_volume "sha256sum /v/${OLD}/docker/global/pg_control | cut -d' ' -f1"; }
if has new && has marker; then
  if [[ "$(on_volume "sed -n 's/^old_pg_control_sha256=//p' ${MARKER}")" != "$(old_control_sum)" ]]; then
    die "Postgres ${OLD} in $VOL ran again after the upgrade to ${NEW} (rollback?): ${NEW} may lack its newest writes. To migrate the current ${OLD} data again, stop the db, then: docker run --rm -v ${VOL}:/v alpine rm -rf /v/${NEW}"
  fi
  log "$VOL already upgraded to ${NEW} by this script, nothing to do"; exit 0
fi
if has newdir && ! has new; then
  log "removing leftover ${NEW}/ without a cluster from $VOL"
  on_volume "rm -rf /v/${NEW}"
elif has newdir; then
  die "$VOL holds ${NEW}/ next to ${OLD}/ without a completed upgrade (interrupted run, or a postgres:${NEW} container initialised an empty cluster). Inspect it; to migrate again from ${OLD}: docker run --rm -v ${VOL}:/v alpine rm -rf /v/${NEW}"
fi

load_credentials
log "upgrading $VOL: Postgres ${OLD} -> ${NEW} (db ${POSTGRES_DB}, user ${POSTGRES_USER})"

# --- Containers to stop: users of the volume, then their compose dependents --
mapfile -t DB_CONTAINERS < <(docker ps --filter "volume=${VOL}" --format '{{.Names}}' | grep -v '^pgup-' || true)
mapfile -t VOL_CONTAINERS < <(docker ps -a --filter "volume=${VOL}" --format '{{.Names}}' | grep -v '^pgup-' || true)  # removed on success
DEPENDENTS=()  # transitively, stop order: dependents of dependents first
queue=("${DB_CONTAINERS[@]}")
while [[ ${#queue[@]} -gt 0 ]]; do
  c="${queue[0]}"; queue=("${queue[@]:1}")
  project="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$c")"
  service="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$c")"
  [[ -z "$project" || -z "$service" ]] && continue
  while read -r name deps; do
    [[ ",${deps}," == *",${service}:"* && " ${DEPENDENTS[*]} " != *" ${name} "* ]] || continue
    if [[ " ${PGUP_KEEP_RUNNING:-} " == *" ${name} "* ]]; then
      log "keeping $name running (PGUP_KEEP_RUNNING)"; continue
    fi
    DEPENDENTS=("$name" "${DEPENDENTS[@]}"); queue+=("$name")
  done < <(docker ps --filter "label=com.docker.compose.project=${project}" \
             --format '{{.Names}} {{.Label "com.docker.compose.depends_on"}}')
done
STOPPED=()

# Armed once the migration starts: any exit before DONE=1 rolls back.
DONE=0
on_exit() {
  local rc=$?
  (( DONE )) && return 0
  log "FAILED (status ${rc}): removing ${NEW}/ from $VOL, keeping Postgres ${OLD}"
  cleanup_tmp
  on_volume "rm -rf /v/${NEW}" || log "could not remove ${NEW}/ from $VOL: remove it by hand"
  local i
  for ((i = ${#STOPPED[@]} - 1; i >= 0; i--)); do
    docker start "${STOPPED[i]}" >/dev/null || log "could not restart ${STOPPED[i]}"
  done
  exit 1
}

stop_all() {
  local c
  for c in "${DEPENDENTS[@]}" "${DB_CONTAINERS[@]}"; do
    log "stopping $c"
    docker stop -t 60 "$c" >/dev/null
    STOPPED+=("$c")  # restarted in reverse: db first
  done
  if [[ -n "$(docker ps -q --filter "volume=${VOL}")" ]]; then
    log "containers still using $VOL:"; docker ps --filter "volume=${VOL}"; false
  fi
}

# TCP readiness: during first-time init the image runs a socket-only server,
# so a TCP answer means init has finished.
wait_ready() {
  local name=$1
  for _ in $(seq 1 90); do
    if docker exec "$name" pg_isready -q -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"; then
      return 0
    fi
    if [[ "$(docker inspect -f '{{.State.Running}}' "$name" 2>/dev/null)" != true ]]; then break; fi
    sleep 1
  done
  log "$name did not become ready:"; docker logs --tail 30 "$name" 2>&1 || true
  false
}

# <name> <image> <major>. The volume is mounted at /pgvol, not the image's
# /var/lib/postgresql: the entrypoint refuses to initdb a fresh
# /var/lib/postgresql/<major>/docker while another major's data sits next to
# it. Same directory layout, so compose's normal mount finds the cluster.
start_tmp() {
  docker run -d --name "$1" --network none \
    -e POSTGRES_DB="$POSTGRES_DB" -e POSTGRES_USER="$POSTGRES_USER" \
    -e POSTGRES_PASSWORD="$POSTGRES_PASSWORD" -e PGDATA="/pgvol/$3/docker" \
    -v "${VOL}:/pgvol" "$2" >/dev/null
  wait_ready "$1"
}

stop_tmp() { docker stop -t 60 "$1" >/dev/null && docker rm -v "$1" >/dev/null; }

psql_tmp() { docker exec "$1" psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "$2"; }

# Exact row count of every user table, one "schema.table|count" line each.
COUNT_SQL="select table_schema || '.' || table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text from information_schema.tables where table_type = 'BASE TABLE' and table_schema not in ('pg_catalog', 'information_schema') order by 1"
EXT_SQL="select extname from pg_extension order by 1"
OTHER_DBS_SQL="select datname from pg_database where not datistemplate and datname not in ('postgres', current_database()) order by 1"

# --- Migrate ----------------------------------------------------------------
for image in "$OLD_IMAGE" "$NEW_IMAGE"; do  # a registry hiccup is fine when the image is here
  docker pull --quiet "$image" >/dev/null || docker image inspect "$image" >/dev/null || die "no image $image"
done
mkdir -p "$DUMP_DIR"
chmod 700 "$DUMP_DIR"
DUMP="${DUMP_DIR}/${VOL}-${OLD}to${NEW}-$(date -u +%Y%m%dT%H%M%SZ).dump"

trap on_exit EXIT
trap 'exit 130' INT TERM HUP
stop_all

log "starting temporary Postgres ${OLD} ($OLD_IMAGE)"
start_tmp "$OLD_TMP" "$OLD_IMAGE" "$OLD"
OTHER_DBS="$(psql_tmp "$OLD_TMP" "$OTHER_DBS_SQL")"
if [[ -n "$OTHER_DBS" ]]; then
  log "cluster holds databases this script does not migrate: ${OTHER_DBS//$'\n'/ }"; false
fi
OLD_COUNTS="$(psql_tmp "$OLD_TMP" "$COUNT_SQL")"
OLD_EXTS="$(psql_tmp "$OLD_TMP" "$EXT_SQL")"
log "dumping ${POSTGRES_DB} ($(wc -l <<<"$OLD_COUNTS") tables) to $DUMP"
docker exec "$OLD_TMP" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$DUMP"
log "dump size $(du -h "$DUMP" | cut -f1); stopping Postgres ${OLD}"
stop_tmp "$OLD_TMP"

log "initialising Postgres ${NEW} ($NEW_IMAGE) in ${VOL}/${NEW}"
start_tmp "$NEW_TMP" "$NEW_IMAGE" "$NEW"
log "restoring"
docker exec -i "$NEW_TMP" pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  --no-owner --role="$POSTGRES_USER" --exit-on-error --single-transaction < "$DUMP"
psql_tmp "$NEW_TMP" 'analyze' >/dev/null
NEW_COUNTS="$(psql_tmp "$NEW_TMP" "$COUNT_SQL")"
NEW_EXTS="$(psql_tmp "$NEW_TMP" "$EXT_SQL")"

if [[ "$OLD_COUNTS" != "$NEW_COUNTS" ]]; then
  log "row counts differ (old < > new):"; diff <(echo "$OLD_COUNTS") <(echo "$NEW_COUNTS") || true
  false
fi
if [[ "$OLD_EXTS" != "$NEW_EXTS" ]]; then
  log "extensions differ (old < > new):"; diff <(echo "$OLD_EXTS") <(echo "$NEW_EXTS") || true
  false
fi
log "row counts match across $(wc -l <<<"$NEW_COUNTS") tables; extensions: ${NEW_EXTS//$'\n'/ }"

log "stopping Postgres ${NEW}"
stop_tmp "$NEW_TMP"
on_volume "printf 'from=${OLD}\nat=$(date -u +%FT%TZ)\ndump=$(basename "$DUMP")\nold_pg_control_sha256=%s\n' \"\$(sha256sum /v/${OLD}/docker/global/pg_control | cut -d' ' -f1)\" > ${MARKER}"
DONE=1
for c in "${VOL_CONTAINERS[@]}"; do
  [[ -n "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$c")" ]] || continue
  log "removing stopped $c (may still be Postgres ${OLD}; compose up recreates it)"
  docker rm "$c" >/dev/null || log "could not remove $c: do not start it, run compose up"
done
log "done. ${VOL}/${OLD} and $DUMP kept for rollback; stopped containers come back with compose up."
