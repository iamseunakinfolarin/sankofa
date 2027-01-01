"""Checks the store listing text against each store's length limits. Run: python3 docs/store/check-lengths.py"""
import re, sys
from pathlib import Path

NAME = 'Sankofa'  # only for measuring; the listing itself uses {{app}}
text = Path(__file__).with_name('listing.md').read_text().replace('{{app}}', NAME).replace('{{site}}', 'https://example.com')
LIMITS = [('Name', 30), ('Subtitle', 30), ('Promotional text', 170), ('Keywords', 100), ('Description', 4000), ('App name', 30), ('Short description', 80)]
ok = True
for title, limit in LIMITS:
    match = re.search(r'^### ' + re.escape(title) + r' \(.*?\)\n\n(.*?)(?=\n### |\n## |\Z)', text, re.S | re.M)
    body = match.group(1).strip()
    good = len(body) <= limit
    ok = ok and good
    print(f"{'ok ' if good else 'TOO LONG'} {title}: {len(body)} of {limit}")
sys.exit(0 if ok else 1)
