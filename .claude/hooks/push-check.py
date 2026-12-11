# Reads a shell command on stdin and reports how it uses "git push": prints PUSH when a real push
# runs, MAIN when a push refspec targets main or master, FORCE when it forces, and PARSE_ERROR when
# the command cannot be tokenised (the caller then falls back to a coarse text match).
# Serves the guard-bash hook (hardening of the build guardrails, meta/hardening).
import os
import re
import shlex
import sys

PROTECTED = {"main", "master"}
SEPARATORS = {";", "&&", "||", "|", "&", "(", ")", "\n", ";;", "|&"}
LAUNCHERS = {"env", "command", "exec", "time", "nohup", "sudo", "xargs", "builtin",
             "then", "do", "else", "!", "{", "if", "while", "until"}
SHELLS = {"bash", "sh", "zsh", "dash", "ksh"}
# git options that take a separate argument
GIT_ARG_OPTS = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path"}
found = set()


def strip_heredocs(text):
    """Remove heredoc bodies (the marker line stays), so prose inside them is never parsed as commands."""
    out, end = [], None
    for line in text.split("\n"):
        if end is not None:
            if line.strip() == end:
                end = None
            continue
        out.append(line)
        m = re.search(r"<<-?\s*(['\"]?)(\w+)\1", line)
        if m and "<<<" not in line:
            end = m.group(2)
    return "\n".join(out)


def tokens(text):
    lex = shlex.shlex(text, posix=True, punctuation_chars=";&|()<>\n")
    lex.whitespace = " \t\r"
    lex.commenters = "#"
    lex.whitespace_split = True
    return list(lex)


def segments(toks):
    seg, skip = [], False
    for t in toks:
        if skip:
            skip = False
            continue
        if t in SEPARATORS or t == "\n":
            if seg:
                yield seg
            seg = []
        elif re.fullmatch(r"[;&|()<>\n]+", t):
            # a redirection such as > >> 2>&1 <: drop it and the word after it
            skip = True
        else:
            seg.append(t)
    if seg:
        yield seg


def check_push(args):
    """args: words after 'git push'."""
    found.add("PUSH")
    positional = []
    for a in args:
        if a.startswith("--"):
            if a in ("--force", "--force-if-includes") or a.startswith("--force-with-lease"):
                found.add("FORCE")
        elif a.startswith("-") and len(a) > 1:
            if "f" in a[1:]:
                found.add("FORCE")
        else:
            positional.append(a)
    for ref in positional[1:]:  # positional[0] is the remote
        if ref.startswith("+"):
            found.add("FORCE")
            ref = ref[1:]
        dst = ref.split(":")[-1]
        dst = dst[len("refs/heads/"):] if dst.startswith("refs/heads/") else dst
        if dst in PROTECTED:
            found.add("MAIN")


def analyse(text, depth=0):
    if depth > 4:
        found.add("PARSE_ERROR")
        return
    for seg in segments(tokens(strip_heredocs(text))):
        analyse_segment(seg, depth)


def analyse_segment(seg, depth):
    i = 0
    while i < len(seg):
        w = seg[i]
        if re.match(r"[A-Za-z_][A-Za-z0-9_]*=", w) or w in ("$",):
            i += 1
        elif w in LAUNCHERS:
            i += 1
            while i < len(seg) and seg[i].startswith("-") and w != "!":
                i += 1
        else:
            break
    if i >= len(seg):
        return
    cmd, rest = os.path.basename(seg[i]), seg[i + 1:]
    # command substitutions that survived inside a double-quoted word still run
    for word in seg:
        for m in re.finditer(r"\$\((.*)\)|`([^`]*)`", word, re.S):
            analyse(m.group(1) or m.group(2), depth + 1)
    if cmd in SHELLS:
        for k, a in enumerate(rest):
            if re.fullmatch(r"-[a-zA-Z]*c", a) and k + 1 < len(rest):
                analyse(rest[k + 1], depth + 1)
    elif cmd == "eval":
        analyse(" ".join(rest), depth + 1)
    elif cmd == "git":
        j = 0
        while j < len(rest) and rest[j].startswith("-"):
            j += 2 if rest[j] in GIT_ARG_OPTS else 1
        if j < len(rest) and rest[j] == "push":
            check_push(rest[j + 1:])


try:
    analyse(sys.stdin.read())
except ValueError:
    found.add("PARSE_ERROR")
print(" ".join(sorted(found)))
