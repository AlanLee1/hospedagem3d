"""C1 · Ferramenta de contraste (WCAG 2.x) e fallback do tema do tenant.

Sem dependências externas (Python 3.10+).

Uso (a partir de qualquer pasta):
  python contrast.py audit                 # tabela de contraste dos pares dos tokens base
  python contrast.py theme <tema.json>     # valida o tema contra o schema e calcula o fallback
  python contrast.py check                 # valida os exemplos e compara com o resultado esperado (exit 1 se divergir)
  python contrast.py check --write         # regrava examples/tenant-theme.*.expected.json

A regra implementada aqui é a referência normativa do C1 para Backend e Frontend
(ver tenant-theme.schema.json, "x-contrast-rule").
"""
from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]  # .../app
TOKENS_DIR = ROOT / "contracts" / "design-tokens"
BASE = TOKENS_DIR / "base.tokens.json"
SCHEMA = TOKENS_DIR / "tenant-theme.schema.json"
EXAMPLES = TOKENS_DIR / "examples"

WHITE = "#FFFFFF"
MIN_TEXT = 4.5
MIN_LARGE = 3.0
MIN_UI = 3.0
L_STEP = 0.02
HOVER_DELTA = 0.06
MAX_STEPS = 50


# ---------- WCAG ----------
def _hex_to_rgb(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")[:6]
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def _lin(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def luminance(h: str) -> float:
    r, g, b = (_lin(c) for c in _hex_to_rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: str, b: str) -> float:
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def ratio(a: str, b: str) -> float:
    """Contraste truncado em 2 casas (nunca arredonda para cima: 4.499 não vira 4.5)."""
    return math.floor(contrast(a, b) * 100) / 100


# ---------- OKLCH ----------
def _srgb_to_oklab(h: str) -> tuple[float, float, float]:
    r, g, b = (_lin(c) for c in _hex_to_rgb(h))
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = (math.copysign(abs(x) ** (1 / 3), x) for x in (l, m, s))
    return (
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    )


def _oklab_to_linear(L: float, a: float, b: float) -> tuple[float, float, float]:
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    )


def to_oklch(h: str) -> tuple[float, float, float]:
    L, a, b = _srgb_to_oklab(h)
    return L, math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360


def _enc(c: float) -> int:
    c = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    return round(min(1.0, max(0.0, c)) * 255)


def from_oklch(L: float, C: float, H: float) -> str:
    """Converte para sRGB; se sair do gamut, reduz o croma (mantém L e matiz)."""
    L = min(1.0, max(0.0, L))
    for _ in range(40):
        a, b = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
        rgb = _oklab_to_linear(L, a, b)
        if all(-1e-4 <= x <= 1 + 1e-4 for x in rgb):
            break
        C *= 0.95
    return "#" + "".join(f"{_enc(x):02X}" for x in rgb)


def shift_lightness(h: str, delta: float) -> str:
    L, C, H = to_oklch(h)
    return from_oklch(L + delta, C, H)


def fix_against(color: str, other: str, minimum: float = MIN_TEXT) -> tuple[str, int]:
    """Anda em passos de 2% de L (OKLCH) até `color` ter `minimum` contra `other`.
    Escurece se `other` for claro; clareia se `other` for escuro. Retorna (cor, passos)."""
    if ratio(color, other) >= minimum:
        return color.upper(), 0
    direction = -1 if luminance(other) > 0.18 else 1
    L, C, H = to_oklch(color)
    for step in range(1, MAX_STEPS + 1):
        cand = from_oklch(L + direction * L_STEP * step, C, H)
        if ratio(cand, other) >= minimum:
            return cand, step
    raise ValueError(f"sem par acessível para {color} contra {other}")


# ---------- tokens base ----------
def load_tokens() -> dict:
    return json.loads(BASE.read_text(encoding="utf-8"))


def tok(tokens: dict, path: str) -> str:
    node = tokens
    for part in path.split("."):
        node = node[part]
    val = node["$value"] if isinstance(node, dict) else node
    if isinstance(val, str) and val.startswith("{"):
        return tok(tokens, val.strip("{}"))
    return val


# (frente, fundo, mínimo, uso)
AUDIT_PAIRS = [
    ("color.text.primary", "color.surface.base", MIN_TEXT, "texto principal sobre fundo areia"),
    ("color.text.primary", "color.surface.raised", MIN_TEXT, "texto principal sobre card"),
    ("color.text.primary", "color.surface.sunken", MIN_TEXT, "texto principal sobre área rebaixada"),
    ("color.text.secondary", "color.surface.base", MIN_TEXT, "texto secundário sobre fundo areia"),
    ("color.text.secondary", "color.surface.raised", MIN_TEXT, "texto secundário sobre card"),
    ("color.text.secondary", "color.surface.sunken", MIN_TEXT, "texto secundário sobre área rebaixada"),
    ("color.text.secondary", "color.surface.placeholder", MIN_TEXT, "legenda sobre placeholder de foto"),
    ("color.text.eyebrow", "color.surface.raised", MIN_TEXT, "sobretítulo sobre card"),
    ("color.text.eyebrow", "color.surface.base", MIN_TEXT, "sobretítulo sobre fundo areia"),
    ("color.brand.primary", "color.surface.base", MIN_TEXT, "link/título na cor da marca sobre areia"),
    ("color.text.on-dark", "color.brand.primary", MIN_TEXT, "texto de botão primário / chip ativo"),
    ("color.text.on-dark", "color.action.cta", MIN_TEXT, "texto do botão de ação (CTA)"),
    ("color.text.on-dark", "color.action.cta-hover", MIN_TEXT, "texto do CTA em hover/pressed"),
    ("color.text.on-dark", "color.surface.scene", MIN_TEXT, "rótulos de POI sobre a cena 3D"),
    ("color.text.on-dark", "color.brand.accent", MIN_LARGE, "accent só em texto >= 24px (grande)"),
    ("color.feedback.info-text", "color.feedback.info-bg", MIN_TEXT, "aviso informativo"),
    ("color.feedback.warn-text", "color.feedback.warn-bg", MIN_TEXT, "aviso de atenção"),
    ("color.feedback.success", "color.surface.raised", MIN_TEXT, "texto de sucesso sobre card"),
    ("color.text.on-dark", "color.feedback.success", MIN_TEXT, "texto sobre selo de sucesso"),
    ("color.feedback.focus-ring", "color.surface.base", MIN_UI, "anel de foco sobre areia (não texto)"),
    ("color.feedback.focus-ring", "color.surface.raised", MIN_UI, "anel de foco sobre card (não texto)"),
    ("color.feedback.focus-ring-on-dark", "color.surface.scene", MIN_UI, "anel de foco sobre a cena 3D (anel interno branco)"),
    ("color.feedback.focus-ring", "color.border.subtle", MIN_UI, "barra de progresso sobre o trilho (não texto)"),
    ("color.feedback.focus-ring", "color.feedback.focus-ring-on-dark", MIN_UI, "anel de foco duplo: anel externo contra o anel interno branco"),
    ("color.text.primary", "color.surface.raised", MIN_UI, "ícone ou código dos botões icon, chips e idioma (não texto)"),
    ("color.border.control", "color.surface.raised", 0, "borda de controle (decorativa; o rótulo identifica o controle)"),
    ("color.3d.available.text", "color.3d.available.fill", MIN_TEXT, "3D/2D disponível: número e preço"),
    ("color.3d.available.ring", "color.surface.raised", MIN_UI, "3D/2D disponível: contorno sobre card"),
    ("color.3d.selected.text", "color.3d.selected.fill", MIN_TEXT, "3D/2D selecionado: texto"),
    ("color.3d.selected.fill", "color.surface.raised", MIN_UI, "3D/2D selecionado: bloco sobre card"),
    ("color.3d.compared.text", "color.3d.compared.fill", MIN_TEXT, "3D/2D comparando: texto"),
    ("color.3d.compared.ring", "color.surface.raised", MIN_UI, "3D/2D comparando: contorno"),
    ("color.3d.dimmed.text", "color.3d.dimmed.fill", MIN_TEXT, "3D/2D fora do filtro: número"),
    ("color.3d.unavailable.text", "color.3d.unavailable.fill", MIN_TEXT, "3D/2D indisponível: número riscado"),
    ("color.3d.unavailable.ring", "color.surface.raised", MIN_UI, "3D/2D indisponível: contorno tracejado"),
]


def audit(tokens: dict) -> list[dict]:
    rows = []
    for fg, bg, minimum, use in AUDIT_PAIRS:
        a, b = tok(tokens, fg), tok(tokens, bg)
        r = ratio(a, b)
        rows.append({"fg": fg, "bg": bg, "fgHex": a, "bgHex": b, "ratio": r, "min": minimum,
                     "pass": r >= minimum, "use": use})
    return rows


# ---------- schema (validador mínimo, cobre só o que o schema do tema usa) ----------
UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
URI_REFERENCE_RE = re.compile(r"^\S+$")  # relative path or absolute URL


def validate(instance, schema, path="$") -> list[str]:
    errs: list[str] = []
    t = schema.get("type")
    types = {"object": dict, "string": str, "integer": int, "number": (int, float)}
    if t and not isinstance(instance, types[t]) or (t in ("integer", "number") and isinstance(instance, bool)):
        return [f"{path}: esperado {t}"]
    if t == "object":
        props = schema.get("properties", {})
        for req in schema.get("required", []):
            if req not in instance:
                errs.append(f"{path}: falta '{req}'")
        for k, v in instance.items():
            if k in props:
                errs += validate(v, props[k], f"{path}.{k}")
            elif schema.get("additionalProperties") is False:
                errs.append(f"{path}: campo não permitido '{k}'")
    if t == "string":
        if "pattern" in schema and not re.search(schema["pattern"], instance):
            errs.append(f"{path}: não casa com {schema['pattern']}")
        if "maxLength" in schema and len(instance) > schema["maxLength"]:
            errs.append(f"{path}: maior que {schema['maxLength']} caracteres")
        if "minLength" in schema and len(instance) < schema["minLength"]:
            errs.append(f"{path}: menor que {schema['minLength']} caracteres")
        fmt = schema.get("format")
        if fmt == "uuid" and not UUID_RE.match(instance):
            errs.append(f"{path}: não é uuid")
        if fmt == "uri-reference" and not URI_REFERENCE_RE.match(instance):
            errs.append(f"{path}: não é uri-reference")
    if "minimum" in schema and isinstance(instance, (int, float)) and instance < schema["minimum"]:
        errs.append(f"{path}: menor que {schema['minimum']}")
    if "enum" in schema and instance not in schema["enum"]:
        errs.append(f"{path}: fora de {schema['enum']}")
    return errs


# ---------- tema do tenant ----------
def resolve_theme(theme: dict, tokens: dict) -> dict:
    """Aplica a regra de contraste do C1 e devolve as cores efetivas + avisos para o painel."""
    surface = tok(tokens, "color.surface.base")
    primary = theme["brand"]["primary"].upper()
    accent = theme["brand"]["accent"].upper()
    default_accent = tok(tokens, "color.brand.accent").upper()

    # 1) primary precisa de 4.5:1 com texto branco (fundo de botão/chip) E como texto sobre a areia.
    p_eff, p_steps = fix_against(primary, WHITE)
    p_eff2, p_steps2 = fix_against(p_eff, surface)
    p_eff, p_steps = p_eff2, p_steps + p_steps2

    # 2) cta: o accent do SaaS usa o token fixo; accent do tenant é derivado.
    if accent == default_accent:
        cta, c_steps, cta_src = tok(tokens, "color.action.cta").upper(), 0, "token base color.action.cta"
    else:
        cta, c_steps = fix_against(accent, WHITE)
        cta_src = "derivado de brand.accent"
    hover = shift_lightness(cta, -HOVER_DELTA) if cta_src != "token base color.action.cta" else tok(tokens, "color.action.cta-hover").upper()

    warnings = []
    if p_steps:
        warnings.append({
            "code": "THEME_PRIMARY_CONTRAST",
            "field": "brand.primary",
            "message": f"A cor principal {primary} tem contraste {ratio(primary, WHITE)}:1 com texto branco e "
                       f"{ratio(primary, surface)}:1 sobre o fundo. Usaremos {p_eff} ({ratio(p_eff, WHITE)}:1 e "
                       f"{ratio(p_eff, surface)}:1).",
        })
    if c_steps:
        warnings.append({
            "code": "THEME_ACCENT_CONTRAST",
            "field": "brand.accent",
            "message": f"A cor de destaque {accent} tem contraste {ratio(accent, WHITE)}:1 com texto branco. "
                       f"Os botões de ação usarão {cta} ({ratio(cta, WHITE)}:1). A cor original segue em ilustrações.",
        })
    return {
        "input": {"primary": primary, "accent": accent},
        "contrastInput": {
            "primaryVsWhite": ratio(primary, WHITE),
            "primaryOnSurfaceBase": ratio(primary, surface),
            "accentVsWhite": ratio(accent, WHITE),
        },
        "effective": {
            "color.brand.primary": p_eff,
            "color.action.primary": p_eff,
            "color.brand.accent": accent,
            "color.action.cta": cta,
            "color.action.cta-hover": hover,
        },
        "contrastEffective": {
            "primaryVsWhite": ratio(p_eff, WHITE),
            "primaryOnSurfaceBase": ratio(p_eff, surface),
            "ctaVsWhite": ratio(cta, WHITE),
            "ctaHoverVsWhite": ratio(hover, WHITE),
        },
        "steps": {"primary": p_steps, "cta": c_steps},
        "ctaSource": cta_src,
        "status": "fallback-applied" if warnings else "ok",
        "warnings": warnings,
    }


def run_theme(path: Path, tokens: dict, schema: dict) -> dict:
    theme = json.loads(path.read_text(encoding="utf-8"))
    errs = validate(theme, schema)
    out = {"file": path.name, "schemaValid": not errs, "schemaErrors": errs}
    if not errs:
        out.update(resolve_theme(theme, tokens))
    return out


def main(argv: list[str]) -> int:
    tokens = load_tokens()
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    cmd = argv[1] if len(argv) > 1 else "check"

    if cmd == "audit":
        rows = audit(tokens)
        print("| Frente | Fundo | Hex | Contraste | Mínimo | OK | Uso |")
        print("|---|---|---|---|---|---|---|")
        for r in rows:
            mn = "—" if r["min"] == 0 else f"{r['min']}:1"
            ok = "sim" if r["pass"] else "NÃO"
            print(f"| `{r['fg']}` | `{r['bg']}` | {r['fgHex']} / {r['bgHex']} | {r['ratio']:.2f}:1 | {mn} | {ok} | {r['use']} |")
        return 0 if all(r["pass"] for r in rows) else 1

    if cmd == "theme":
        print(json.dumps(run_theme(Path(argv[2]), tokens, schema), ensure_ascii=False, indent=2))
        return 0

    if cmd == "check":
        write = "--write" in argv
        failed = False
        rows = audit(tokens)
        bad = [r for r in rows if not r["pass"]]
        print(f"audit: {len(rows) - len(bad)}/{len(rows)} pares passam")
        for r in bad:
            print(f"  FALHA {r['fg']} sobre {r['bg']}: {r['ratio']}:1 < {r['min']}:1")
            failed = True
        if tok(tokens, "color.action.cta").upper() != "#A9521F":
            print("  FALHA color.action.cta != #A9521F")
            failed = True
        for name, expect_status in (("valid", "ok"), ("bad-contrast", "fallback-applied")):
            src = EXAMPLES / f"tenant-theme.{name}.json"
            exp = EXAMPLES / f"tenant-theme.{name}.expected.json"
            res = run_theme(src, tokens, schema)
            if write:
                exp.write_text(json.dumps(res, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            ok = res["schemaValid"] and res.get("status") == expect_status
            if exp.exists():
                ok = ok and json.loads(exp.read_text(encoding="utf-8")) == res
            print(f"{src.name}: schema={'ok' if res['schemaValid'] else res['schemaErrors']} "
                  f"status={res.get('status')} -> {'ok' if ok else 'FALHA'}")
            failed |= not ok
        # o schema precisa recusar campos fora do C1
        intruso = json.loads((EXAMPLES / "tenant-theme.valid.json").read_text(encoding="utf-8"))
        intruso["color"] = {"3d": {"available": "#FF0000"}}
        rejected = bool(validate(intruso, schema))
        print(f"schema recusa campo fora do C1 (color.3d): {'ok' if rejected else 'FALHA'}")
        failed |= not rejected
        return 1 if failed else 0

    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
