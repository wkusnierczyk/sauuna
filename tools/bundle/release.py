"""What the GitHub release of this version says, and whether a tag may publish it (design.md, section 12.2).

    python tools/bundle/release.py                                   `make release-dry-run`: prints the bundle's files, the
                                                                     notes, and what a tag of this commit would be refused for
    python tools/bundle/release.py --tag v1.2.3 [--notes <file>]     for release.yml: refuses a tag that is not VERSION's, not
                                                                     this commit's or not on main, and a FONTLOG entry that is
                                                                     missing or not dated; else writes the notes

The notes are the version's entry in FONTLOG.txt. Only Python's own library and git are needed.
"""

import argparse
import re
import subprocess
import sys
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]


def entry_of(log, version):
    """The version's entry in the font log: its heading, and its lines."""
    lines = log.split("\nChangeLog\n", 1)[-1].split("\nAcknowledgements\n", 1)[0].splitlines()
    starts = [i for i, line in enumerate(lines) if re.search(r" Sauuna version \S+$", line)]
    mine = [i for i in starts if lines[i].endswith(f" Sauuna version {version}")]
    if len(mine) != 1:
        raise ValueError(f"FONTLOG.txt has {len(mine) or 'no'} entries for the version {version}")
    end = next((i for i in starts if i > mine[0]), len(lines))
    body = "\n".join(lines[mine[0] + 1:end]).strip()
    if not body:
        raise ValueError(f"FONTLOG.txt's entry for the version {version} is empty")
    return lines[mine[0]], body


def markdown(entry):
    """The entry as Markdown: its lines joined, as GitHub breaks a release's text at every one, and its marks as they are."""
    joined = re.sub(r"\n[ \t]+(?=\S)", " ", entry)
    return re.sub(r"([\\`*_<>\[\]#])", r"\\\1", joined) + "\n"


def git(*args):
    return subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True)


def refusals(tag, version, heading):
    """Why this tag, on this commit, may not publish the version."""
    out = []
    if tag != f"v{version}":
        out.append(f"the tag is {tag}, VERSION says {version}")
    if not re.match(r"\d{1,2} [A-Z][a-z]+ \d{4} \(", heading):
        out.append(f'FONTLOG.txt\'s entry is not dated, as in "5 January 2027 (...)": {heading}')
    if git("merge-base", "--is-ancestor", "HEAD", "origin/main").returncode:
        out.append("the commit is not on origin/main")
    return out


def main():
    parser = argparse.ArgumentParser(description="The release's notes, and whether its tag may publish it.")
    parser.add_argument("--tag")
    parser.add_argument("--notes", type=Path)
    args = parser.parse_args()
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    try:
        heading, body = entry_of((ROOT / "FONTLOG.txt").read_text(encoding="utf-8"), version)
    except ValueError as error:
        sys.exit(f"release: FAIL {error}")
    notes, wrong = markdown(body), refusals(args.tag or f"v{version}", version, heading)
    if args.tag:
        here, tagged = (git("rev-parse", "--verify", "--quiet", f"{name}^{{commit}}").stdout for name in ("HEAD", f"refs/tags/{args.tag}"))
        if here != tagged:
            wrong.append(f"the tag {args.tag} is not on this commit")
        if wrong:
            sys.exit("\n".join(f"release: FAIL {what}" for what in wrong))
    if args.notes:
        args.notes.write_text(notes, encoding="utf-8")
    if args.tag:
        print(f"release: {args.tag} is VERSION's, on this commit and on main; its entry: {heading}")
        return
    path = ROOT / "build" / f"Sauuna-{version}.zip"
    print(f"release: a dry run, nothing is published. Sauuna {version}, with {path.name}")
    if path.exists():
        print(f"release: {path.stat().st_size} bytes:")
        for info in ZipFile(path).infolist():
            print(f"release: {info.file_size:>8}  {info.filename}")
    print(f"release: the notes:\n\n{notes}")
    for what in wrong:
        print(f"release: a tag v{version} here, now, would be refused: {what}")


if __name__ == "__main__":
    main()
