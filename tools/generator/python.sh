#!/bin/sh
# Runs Python for the generator, with the packages requirements.txt pins and never the system's:
#
#   [PYTHON=python3.13] tools/generator/python.sh <script> [<argument> ...]
#
# Each Python and each set of pins has an environment of its own, under .venv/, named for them. So another PYTHON, a new
# version of the same one and new pins each get a new environment, by themselves. One that no longer runs, as when an
# upgrade took its Python away, or whose installation was cut short, is made again from nothing in its place. Debian and
# Ubuntu want the package python3-venv.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
pins=$here/requirements.txt
python=${PYTHON:-python3}

"$python" -c '' || { echo "python.sh: PYTHON=$python does not run" >&2; exit 1; }
"$python" -c 'import sys; sys.exit(sys.version_info < (3, 9))' || {
    echo "python.sh: PYTHON=$python is $("$python" -V 2>&1); the generator needs Python 3.9 or newer" >&2
    exit 1
}
name=$("$python" -c '
import hashlib, platform, sys
which = hashlib.sha256(sys.base_prefix.encode() + open(sys.argv[1], "rb").read()).hexdigest()
print(platform.python_version(), platform.machine(), which[:8], sep="-")' "$pins")
env=$here/../../.venv/$name

# .complete is written last: without it the packages may be there in part
if [ ! -e "$env/.complete" ] || ! "$env/bin/python" -c 'import fontTools, brotli' 2>/dev/null; then
    echo "python.sh: making .venv/$name" >&2
    "$python" -m venv --clear "$env"
    "$env/bin/python" -m pip install --quiet --disable-pip-version-check --require-hashes --only-binary :all: -r "$pins"
    : > "$env/.complete"
fi
exec "$env/bin/python" "$@"
