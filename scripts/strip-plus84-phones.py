#!/usr/bin/env python3
"""One-shot: replace display/mock +84 phone prefixes with VN local 0… format."""
from __future__ import annotations

import pathlib
import re

ROOTS = [pathlib.Path("apps"), pathlib.Path("packages")]
SKIP = {"node_modules", ".git", "dist", "build"}

REPLACEMENTS = [
    ("'+84 ••••••••", "'09••••••••"),
    ('"+84 ••••••••', '"09••••••••'),
    ("'+84 ••••••", "'09••••"),
    ('"+84 ••••••', '"09••••'),
    ("'+84 1900 0000'", "'1900 0000'"),
    ('"+84 1900 0000"', '"1900 0000"'),
    ("dialCode: '+84'", "dialCode: ''"),
    ('dialCode: "+84"', 'dialCode: ""'),
    ("supportPhone: '+84 1900 0000'", "supportPhone: '1900 0000'"),
]


def main() -> None:
    for root in ROOTS:
        if not root.exists():
            continue
        for path in root.rglob("*"):
            if not path.is_file():
                continue
            if any(part in SKIP for part in path.parts):
                continue
            if path.suffix not in {".ts", ".tsx", ".js", ".jsx", ".css", ".md"}:
                continue
            # Keep auth phone.ts internal toSupabaseAuthPhone as-is
            if path.as_posix().endswith("packages/supabase/src/auth/phone.ts"):
                continue
            try:
                text = path.read_text(encoding="utf-8")
            except OSError:
                continue
            new = text
            for a, b in REPLACEMENTS:
                new = new.replace(a, b)

            def to_local(m: re.Match[str]) -> str:
                digits = m.group(1)
                local = "0" + digits[-9:] if len(digits) >= 9 else "0" + digits
                quote = m.group(0)[0]
                return f"{quote}{local}{quote}"

            new = re.sub(r"(['\"])\+84(\d{8,12})\1", to_local, new)
            new = re.sub(
                r"placeholder=(['\"])\+84",
                r"placeholder=\g<1>09",
                new,
            )
            if new != text:
                path.write_text(new, encoding="utf-8")
                print(f"updated {path}")


if __name__ == "__main__":
    main()
