#!/usr/bin/env python3
"""Genera el subset de bootstrap-icons (fuente + CSS) con SOLO los iconos usados.

Uso: python3 scripts/subset-icons.py   (requiere fonttools + brotli)
Escanea src/ e index.html en busca de `bi-<nombre>` y le suma EXTRA. Si añades un
icono nuevo, vuelve a ejecutarlo (un icono ausente se pinta como cuadrado vacío).
Salida: src/assets/bi-subset.woff2 y src/styles/icons.css (ambos versionados).
"""
import re, subprocess, pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
css = (root / "node_modules/bootstrap-icons/font/bootstrap-icons.css").read_text()
font = root / "node_modules/bootstrap-icons/font/fonts/bootstrap-icons.woff2"
codes = dict(re.findall(r'\.(bi-[a-z0-9-]+)::before \{ content: "\\([0-9a-f]+)"', css))

EXTRA = {"bi-share", "bi-instagram", "bi-youtube", "bi-link-45deg", "bi-chevron-left",
         "bi-chevron-up", "bi-arrow-up-right", "bi-info-circle", "bi-envelope",
         "bi-globe", "bi-check2", "bi-x", "bi-phone", "bi-tablet", "bi-pause-fill",
         "bi-play-fill", "bi-window-desktop", "bi-shield-check", "bi-patch-check-fill"}
used = set(EXTRA)
for p in list((root / "src").rglob("*")) + [root / "index.html"]:
    if p.suffix in {".vue", ".ts", ".json", ".html", ".css"} and p.name != "icons.css":
        used |= set(re.findall(r"\bbi-[a-z0-9-]+", p.read_text(errors="ignore")))
used = {u for u in used if u in codes}
missing = sorted(u for u in used if u not in codes)
unicodes = ",".join("U+" + codes[u] for u in sorted(used))
out = root / "src/assets/bi-subset.woff2"
subprocess.run(["pyftsubset", str(font), f"--unicodes={unicodes}", "--flavor=woff2",
                f"--output-file={out}", "--layout-features="], check=True)
head = css[css.index(".bi::before"):css.index(".bi-123::before")]
rules = "\n".join(f'.{u}::before {{ content: "\\{codes[u]}"; }}' for u in sorted(used))
(root / "src/styles/icons.css").write_text(
    "/* GENERADO por scripts/subset-icons.py (bootstrap-icons v1.13.1, MIT). No editar a mano. */\n"
    '@font-face {\n  font-display: block;\n  font-family: "bootstrap-icons";\n'
    '  src: url("../assets/bi-subset.woff2") format("woff2");\n}\n\n' + head + rules + "\n")
print(len(used), "iconos,", out.stat().st_size, "bytes")
