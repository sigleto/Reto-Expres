from __future__ import annotations

import hashlib
import json
import sys
import unicodedata
from datetime import date, timedelta
from pathlib import Path
from typing import Any


BASE_DIR = Path(__file__).resolve().parent
INPUT_FILE = BASE_DIR / "lote_30_raw.json"
OUTPUT_DIR = BASE_DIR / "output_challenges"
START_DATE_STR = "2026-12-06"
START_NUMBER = 44
EXPECTED_CHALLENGES = 30
TIME_LIMIT_SEC = 90
MAX_MISTAKES = 2
EXPECTED_ROUNDS = 5
EXPECTED_OPTIONS = 4
MAX_PROMPT_LEN = 135
MAX_OPTION_LEN = 60
MAX_EXPLANATION_LEN = 155
EXPECTED_CATEGORIES = [
    "Idioma y uso cotidiano",
    "Geografía y entorno",
    "Lógica y números rápidos",
    "Consumo y vida práctica",
    "Cultura y curiosidades",
]


def normalize_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value).casefold()
    return " ".join(normalized.split())


def round_signature(round_obj: dict[str, Any]) -> str:
    """Hash of the meaningful round content, independent of IDs and whitespace."""
    labels = sorted(normalize_text(option["label"]) for option in round_obj["options"])
    intruder_label = next(
        option["label"]
        for option in round_obj["options"]
        if option["id"] == round_obj["intruderId"]
    )
    canonical = {
        "category": normalize_text(round_obj["category"]),
        "prompt": normalize_text(round_obj["prompt"]),
        "options": labels,
        "intruder": normalize_text(intruder_label),
    }
    encoded = json.dumps(canonical, ensure_ascii=False, sort_keys=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def add_error(errors: list[str], prefix: str, message: str) -> None:
    errors.append(f"{prefix} {message}")


def validate_and_export(
    input_file: str | Path = INPUT_FILE,
    start_date_str: str = START_DATE_STR,
    start_number: int = START_NUMBER,
    output_dir: str | Path = OUTPUT_DIR,
) -> bool:
    errors: list[str] = []
    warnings: list[str] = []
    valid_challenges: list[dict[str, Any]] = []
    seen_signatures: dict[str, str] = {}
    recent_intruders: list[tuple[int, str, str]] = []
    last_intruder_by_category: dict[str, tuple[int, str]] = {}

    try:
        start_date = date.fromisoformat(start_date_str)
        if start_date.isoformat() != start_date_str:
            raise ValueError
    except ValueError:
        print(f"Error crítico: fecha inicial inválida: {start_date_str!r}.")
        return False

    try:
        with Path(input_file).open("r", encoding="utf-8") as source:
            data = json.load(source)
    except (OSError, json.JSONDecodeError) as error:
        print(f"Error crítico: no se pudo leer el JSON de entrada: {error}")
        return False

    if not isinstance(data, list):
        print("Error crítico: el JSON de entrada debe ser un array de retos.")
        return False
    if len(data) != EXPECTED_CHALLENGES:
        add_error(
            errors,
            "[Lote]",
            f"Debe contener exactamente {EXPECTED_CHALLENGES} retos; contiene {len(data)}.",
        )

    for challenge_index, challenge in enumerate(data):
        challenge_date = start_date + timedelta(days=challenge_index)
        date_id = challenge_date.isoformat()
        number = start_number + challenge_index
        prefix = f"[{date_id} · #{number:03d}]"

        if not isinstance(challenge, dict):
            add_error(errors, prefix, "Cada reto debe ser un objeto JSON.")
            continue

        challenge["challengeId"] = date_id
        challenge["number"] = number
        challenge["title"] = f"Reto Exprés #{number:03d}"
        challenge["timeLimitSec"] = TIME_LIMIT_SEC
        challenge["maxMistakes"] = MAX_MISTAKES

        rounds = challenge.get("rounds")
        if not isinstance(rounds, list) or len(rounds) != EXPECTED_ROUNDS:
            add_error(
                errors,
                prefix,
                f"Debe tener exactamente {EXPECTED_ROUNDS} rondas.",
            )
            continue

        challenge_valid = True
        for round_index, round_obj in enumerate(rounds):
            round_prefix = f"{prefix} · Ronda {round_index + 1}"
            if not isinstance(round_obj, dict):
                add_error(errors, round_prefix, "La ronda debe ser un objeto JSON.")
                challenge_valid = False
                continue

            raw_options = round_obj.get("options")
            if isinstance(raw_options, dict):
                round_obj["options"] = [
                    {"id": option_id, "label": label}
                    for option_id, label in raw_options.items()
                ]

            required_fields = ("id", "category", "prompt", "options", "intruderId", "explanation")
            for field in required_fields:
                if field not in round_obj:
                    add_error(errors, round_prefix, f"Falta el campo obligatorio '{field}'.")
                    challenge_valid = False

            for field in ("id", "category", "prompt", "intruderId", "explanation"):
                value = round_obj.get(field)
                if not isinstance(value, str) or not value.strip():
                    add_error(errors, round_prefix, f"'{field}' debe ser texto no vacío.")
                    challenge_valid = False

            if round_obj.get("category") != EXPECTED_CATEGORIES[round_index]:
                add_error(
                    errors,
                    round_prefix,
                    f"La categoría debe ser '{EXPECTED_CATEGORIES[round_index]}'.",
                )
                challenge_valid = False

            prompt = round_obj.get("prompt")
            explanation = round_obj.get("explanation")
            if isinstance(prompt, str) and len(prompt) > MAX_PROMPT_LEN:
                add_error(
                    errors,
                    round_prefix,
                    f"Consigna supera {MAX_PROMPT_LEN} caracteres ({len(prompt)}).",
                )
                challenge_valid = False
            if isinstance(explanation, str) and len(explanation) > MAX_EXPLANATION_LEN:
                add_error(
                    errors,
                    round_prefix,
                    f"Explicación supera {MAX_EXPLANATION_LEN} caracteres ({len(explanation)}).",
                )
                challenge_valid = False

            options = round_obj.get("options")
            if not isinstance(options, list) or len(options) != EXPECTED_OPTIONS:
                add_error(
                    errors,
                    round_prefix,
                    f"Debe tener exactamente {EXPECTED_OPTIONS} opciones.",
                )
                challenge_valid = False
                continue

            options_valid = True
            option_ids: list[str] = []
            normalized_labels: list[str] = []
            for option_index, option in enumerate(options, start=1):
                option_prefix = f"{round_prefix} · Opción {option_index}"
                if not isinstance(option, dict):
                    add_error(errors, option_prefix, "La opción debe ser un objeto JSON.")
                    options_valid = False
                    continue

                option_id = option.get("id")
                label = option.get("label")
                if not isinstance(option_id, str) or not option_id.strip():
                    add_error(errors, option_prefix, "El id debe ser texto no vacío.")
                    options_valid = False
                else:
                    option_ids.append(option_id)

                if not isinstance(label, str) or not label.strip():
                    add_error(errors, option_prefix, "El texto debe ser no vacío.")
                    options_valid = False
                    continue

                if len(label) > MAX_OPTION_LEN:
                    add_error(
                        errors,
                        option_prefix,
                        f"El texto supera {MAX_OPTION_LEN} caracteres ({len(label)}).",
                    )
                    options_valid = False
                normalized = normalize_text(label)
                if not normalized:
                    add_error(errors, option_prefix, "El texto no puede estar vacío.")
                    options_valid = False
                normalized_labels.append(normalized)

            if len(option_ids) != EXPECTED_OPTIONS or len(set(option_ids)) != EXPECTED_OPTIONS:
                add_error(errors, round_prefix, "Los cuatro ids de opción deben ser únicos.")
                options_valid = False
            if (
                len(normalized_labels) != EXPECTED_OPTIONS
                or len(set(normalized_labels)) != EXPECTED_OPTIONS
            ):
                add_error(errors, round_prefix, "Los textos de opción deben ser únicos.")
                options_valid = False

            intruder_id = round_obj.get("intruderId")
            if not isinstance(intruder_id, str) or intruder_id not in option_ids:
                add_error(
                    errors,
                    round_prefix,
                    f"intruderId {intruder_id!r} no coincide con ningún id de opción.",
                )
                challenge_valid = False
                continue
            if not options_valid:
                challenge_valid = False
                continue

            intruder_label = next(
                option["label"] for option in options if option["id"] == intruder_id
            )
            absolute_round_index = challenge_index * EXPECTED_ROUNDS + round_index

            signature = round_signature(round_obj)
            if signature in seen_signatures:
                warnings.append(
                    f"{round_prefix} Ronda duplicada normalizada; ya aparece en "
                    f"{seen_signatures[signature]}."
                )
            else:
                seen_signatures[signature] = round_prefix

            for previous_index, previous_id, previous_label in recent_intruders:
                distance = absolute_round_index - previous_index
                if distance <= 3 and intruder_id == previous_id:
                    warnings.append(
                        f"{round_prefix} Repite la posición intrusa '{intruder_id}' "
                        f"a solo {distance} ronda(s) de distancia."
                    )
                if distance <= 3 and normalize_text(intruder_label) == normalize_text(
                    previous_label
                ):
                    warnings.append(
                        f"{round_prefix} Repite el texto intruso {intruder_label!r} "
                        f"a solo {distance} ronda(s) de distancia."
                    )

            previous_category_intruder = last_intruder_by_category.get(round_obj["category"])
            if (
                previous_category_intruder is not None
                and previous_category_intruder[0] == challenge_index - 1
                and previous_category_intruder[1] == intruder_id
            ):
                warnings.append(
                    f"{round_prefix} Repite la posición intrusa de la misma categoría "
                    "en días consecutivos."
                )
            last_intruder_by_category[round_obj["category"]] = (
                challenge_index,
                intruder_id,
            )
            recent_intruders.append(
                (absolute_round_index, intruder_id, intruder_label)
            )
            recent_intruders = recent_intruders[-3:]

        if challenge_valid:
            valid_challenges.append(challenge)

    print(f"=== VALIDACIÓN DEL LOTE ({len(data)} retos) ===")
    print(f"Rango: #{start_number:03d}–#{start_number + len(data) - 1:03d}")
    print(f"Fechas: {start_date.isoformat()}–{(start_date + timedelta(days=max(0, len(data) - 1))).isoformat()}")
    print(f"Errores críticos: {len(errors)}")
    for error in errors:
        print(f"  ERROR: {error}")

    print(f"Avisos de duplicado/proximidad: {len(warnings)}")
    for warning in warnings:
        print(f"  AVISO: {warning}")

    if errors:
        print("\nExportación cancelada; corrige los errores críticos.")
        return False

    destination = Path(output_dir)
    destination.mkdir(parents=True, exist_ok=True)
    bundle_path = destination / "challenges_bundle.json"
    with bundle_path.open("w", encoding="utf-8", newline="\n") as bundle:
        json.dump(valid_challenges, bundle, ensure_ascii=False, indent=2)
        bundle.write("\n")

    generated_files = [bundle_path]
    for challenge in valid_challenges:
        daily_path = destination / f"{challenge['challengeId']}.json"
        with daily_path.open("w", encoding="utf-8", newline="\n") as daily:
            json.dump(challenge, daily, ensure_ascii=False, indent=2)
            daily.write("\n")
        generated_files.append(daily_path)

    print(f"\nRetos exportados: {len(valid_challenges)}")
    print(f"Rondas exportadas: {len(valid_challenges) * EXPECTED_ROUNDS}")
    print(f"Archivos generados en {destination}:")
    for generated_file in generated_files:
        print(f"  {generated_file.name}")
    return True


if __name__ == "__main__":
    raise SystemExit(0 if validate_and_export() else 1)
