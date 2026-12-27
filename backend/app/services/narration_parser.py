from __future__ import annotations

import re
from dataclasses import dataclass

BANK_CODES = {
    "UTIB", "SBIN", "HDFC", "ICIC", "YESB", "CNRB", "IOBA", "IDIB", "PUNB",
    "CIUB", "BARB", "KKBK", "INDB", "FDRL", "MAHB", "BKID", "CBIN", "UCBA",
    "NSPB", "AIRP", "PYTM", "JIOP", "TMBL", "KVBL", "CSBK", "SIBL", "UBIN",
}

GENERIC_UPI_PARTS = {
    "upi", "pay", "pay vi", "paymen", "payment", "paid via", "sent usi",
    "upiint", "upii", "verifi", "comple", "db", "p2v", "p2m", "p2a", "cr", "dr",
    "mandate", "mandatee", "na", "ok", "txn", "transfer",
}

BANK_NAME_RE = re.compile(
    r"(bank|paym|nsdl|yesbank|yespay|airtel\s+payments|state\s+bank|hdfc|icici|axis|kotak|canara|indian\s+overseas|indian\s+bank|federal|union\s+bank|baroda|city\s+union|tamilnad|punjab|indusind)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class ParsedNarration:
    upi_type: str | None  # "P2M" | "P2A" | None
    reference_no: str | None
    payee_name: str
    payee_key: str  # UPPERCASE, no punctuation, single spaces
    note_hint: str | None
    is_mandate: bool
    is_interest: bool


def make_payee_key(text: str) -> str:
    """Normalize to UPPERCASE, alphanumeric + single spaces only."""
    cleaned = re.sub(r"[^A-Za-z0-9\s]", " ", text.upper())
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:120]


def _clean_part(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _is_noise_part(part: str) -> bool:
    low = part.lower().strip()
    if not low:
        return True
    if low in GENERIC_UPI_PARTS:
        return True
    if part.upper() in BANK_CODES:
        return True
    if re.fullmatch(r"[A-Z]{4}", part.strip()):
        return True
    if BANK_NAME_RE.search(part):
        return True
    return False


def parse_narration(raw: str, existing_ref: str | None = None) -> ParsedNarration:
    """
    Parse Indian bank narrations, tolerating trailing and double slashes:
      UPI/<P2M|P2A>/<ref>/<payee>/<remaining parts...>
    Also detects Int.Pd interest credit lines.
    """
    trimmed = raw.strip()
    is_interest = bool(re.search(r"\bint\.?\s*pd\b", trimmed, re.IGNORECASE))

    if trimmed.upper().startswith("UPI/"):
        raw_parts = trimmed.split("/")
        # Keep positional alignment for first 4 parts (UPI, type, ref, payee)
        parts = [_clean_part(p) for p in raw_parts]
        upi_type_raw = parts[1].upper() if len(parts) > 1 else ""
        upi_type = upi_type_raw if upi_type_raw in ("P2M", "P2A") else None
        ref_candidate = parts[2] if len(parts) > 2 and parts[2] else None
        payee_name = parts[3] if len(parts) > 3 and parts[3] else trimmed
        remaining = [p for p in parts[4:] if p]

        is_mandate = any("MANDATE" in p.upper() for p in remaining)

        notes: list[str] = []
        for p in remaining:
            if "MANDATE" in p.upper():
                continue
            if _is_noise_part(p):
                continue
            notes.append(p)
        note_hint = " ".join(notes).strip()[:120] or None

        final_ref = existing_ref.strip() if existing_ref and existing_ref.strip() else ref_candidate
        if final_ref == "-":
            final_ref = None

        return ParsedNarration(
            upi_type=upi_type,
            reference_no=final_ref[:120] if final_ref else None,
            payee_name=payee_name[:200],
            payee_key=make_payee_key(payee_name),
            note_hint=note_hint,
            is_mandate=is_mandate,
            is_interest=is_interest,
        )

    # Non-UPI narration
    payee_name = _clean_part(trimmed)[:200] or "Transaction"
    final_ref = existing_ref.strip() if existing_ref and existing_ref.strip() else None
    if final_ref == "-":
        final_ref = None

    return ParsedNarration(
        upi_type=None,
        reference_no=final_ref[:120] if final_ref else None,
        payee_name=payee_name,
        payee_key=make_payee_key("INTEREST" if is_interest else payee_name),
        note_hint=None,
        is_mandate="MANDATE" in trimmed.upper(),
        is_interest=is_interest,
    )
