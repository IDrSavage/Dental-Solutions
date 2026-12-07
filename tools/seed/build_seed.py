"""يبني data-private/seed_standards.sql من ملفات JSON المستخرجة من كتب سباهي.

التشغيل (من مجلد spahi-platform):
    py tools/seed/build_seed.py

المخرج يحتوي نص المعايير المحمي بالحقوق، لذلك يكتب داخل data-private/ (مستثنى من git).
الملف قابل لإعادة التشغيل: المعرّفات ثابتة (uuid5) وكل insert فيه on conflict do update.
"""
import json
import re
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PRIV = ROOT / "data-private"
NS = uuid.UUID("6f1c2b1e-6c1a-4b8e-9a51-5b7f0c2d9e10")


def uid(*parts):
    return str(uuid.uuid5(NS, "|".join(parts)))


def q(s):
    if s is None:
        return "null"
    return "'" + str(s).replace("'", "''") + "'"


AR_FORMS = re.compile(r"[؀-ۿﭐ-﷿ﹰ-﻿]+")
BIDI = re.compile(r"[‎‏‪-‮﻿]")


def clean(t):
    t = BIDI.sub("", t or "")
    t = AR_FORMS.sub(" ", t)
    t = t.replace("\t", " ").replace("’", "'").replace("‘", "'")
    t = t.replace("“", '"').replace("”", '"')
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"\s+([,.;:)])", r"\1", t)
    t = re.sub(r"\(\s+", "(", t)
    return t


PROGRAMS = {
    "DENTAL_2022": dict(
        file="dental_2022.json", name_en="CBAHI National Standards for Dental Centers",
        name_ar="المعايير الوطنية لمراكز الأسنان", edition="First Edition 2022",
        effective="2022-01-01", ftype="dental_center", core_full="false", min_pct="null",
        chapters=[
            ("LD", "Leadership", "القيادة", None),
            ("PC", "Provision of Care", "تقديم الرعاية", None),
            ("DL", "Dental Laboratory", "معمل الأسنان", "dental_lab"),
            ("MOI", "Management of Information", "إدارة المعلومات", None),
            ("IPC", "Infection Prevention and Control", "الوقاية من العدوى ومكافحتها", None),
            ("FMS", "Facility Management and Safety", "إدارة المنشأة والسلامة", None),
        ],
        core=set(),
    ),
    "AMBULATORY_2020": dict(
        file="ambulatory_2020.json", name_en="CBAHI National Standards for Ambulatory Care Centers",
        name_ar="المعايير الوطنية للمراكز والمجمعات الطبية الخارجية", edition="First Edition 2019",
        effective="2020-01-01", ftype="ambulatory_center", core_full="true", min_pct="50",
        chapters=[
            ("LD", "Leadership", "القيادة", None),
            ("PC", "Provision of Care", "تقديم الرعاية", None),
            ("LB", "Laboratory", "المختبر", "laboratory"),
            ("RD", "Radiology", "الأشعة", "radiology"),
            ("DN", "Dental Services", "خدمات الأسنان", "dental"),
            ("MM", "Medication Management", "إدارة الأدوية", "pharmacy"),
            ("MOI", "Management of Information", "إدارة المعلومات", None),
            ("IPC", "Infection Prevention and Control", "الوقاية من العدوى ومكافحتها", None),
            ("FMS", "Facility Management and Safety", "إدارة المنشأة والسلامة", None),
            ("DPU", "Day Procedure Unit", "وحدة إجراءات اليوم الواحد", "day_procedure"),
            ("DA", "Dermatology and Aesthetics", "الجلدية والتجميل", "dermatology"),
        ],
        # 5 من 8 معروفة؛ الثلاثة الباقية تُحدد يدوياً من الكتاب
        core={"LD.13", "LD.14", "RD.2", "MOI.7", "IPC.11"},
    ),
}

# دليل عملية الاعتماد لمراكز الأسنان 2023: الوثائق المطلوبة
# نص سباهي، فمحفوظ في data-private/dental_documents.json (لا يرفع على GitHub)
# كل عنصر: source, num, name_en, name_ar, refs
def load_dental_docs():
    path = PRIV / "dental_documents.json"
    if not path.exists():
        return []
    return [(d["source"], d["num"], d["name_en"], d["name_ar"], d["refs"]) for d in json.loads(path.read_text(encoding="utf8"))]


DENTAL_DOCS = load_dental_docs()

# أقسام دليل الأسنان ← طريقة التحقق
GUIDE_SECTIONS = [
    (r"^Leadership & Quality Interview", "interview"),
    (r"^Dental Laboratory Visit", "tour"),
    (r"^Management of Information Tour", "tour"),
    (r"^Facility Management and Safety \(FMS\) Tour", "tour"),
    (r"^Infection Prevention and Control \(IPC\) Tour", "observation"),
    (r"^Document Review", "document"),
    (r"^\s*Dental Record Review Tool", "record_review"),
    (r"^\s*Personnel File Review Tool", "personnel_file"),
]


def evidence_from_guide(std_codes, sub_codes):
    """substandard code -> set(evidence methods) من دليل عملية الاعتماد للأسنان."""
    path = PRIV / "dental_guide_2023.txt"
    out = {}
    if not path.exists():
        return out
    lines = path.read_text(encoding="utf8").split("\n")
    method = None
    code_re = re.compile(r"\b((?:LD|PC|DL|MOI|IPC|FMS)\.\d+(?:\.\d+)?)\b")
    for i, line in enumerate(lines):
        if i > 100:
            for pat, m in GUIDE_SECTIONS:
                if re.match(pat, line):
                    method = m
                    break
        if not method:
            continue
        for code in code_re.findall(line):
            if code in sub_codes:
                out.setdefault(code, set()).add(method)
            elif code in std_codes:
                for sc in std_codes[code]:
                    out.setdefault(sc, set()).add(method)
    return out


def main():
    sql = [
        "-- منصة جاهزية سباهي: مكتبة المعايير (يحتوي نصاً محمياً بحقوق سباهي، لا يُرفع على GitHub)",
        "-- مولّد تلقائياً بواسطة tools/seed/build_seed.py",
        "begin;",
    ]
    report = []
    for pcode, p in PROGRAMS.items():
        data = json.loads((PRIV / p["file"]).read_text(encoding="utf8"))
        # المحلل أحياناً يقرأ سطراً من الشرح يبدأ برمز معيار فرعي كأنه معيار جديد مكرر.
        # النص بعده هو بقية الشرح، فنرجعه لآخر الشرح ونحذف التكرار.
        for s in data:
            seen, subs = set(), []
            for x in s["subs"]:
                if x["code"] in seen:
                    s["exp"] = (s["exp"] + " " + x["code"] + " " + x["text"]).strip()
                    report.append(f"{pcode}: duplicate {x['code']} folded back into the explanation")
                    continue
                seen.add(x["code"])
                subs.append(x)
            s["subs"] = subs
        pid = uid(pcode)
        sql.append(
            "insert into standard_programs (id, code, name_en, name_ar, edition, effective_date, facility_type, "
            "pass_threshold_pct, core_must_be_full, min_standard_pct) values "
            f"({q(pid)}, {q(pcode)}, {q(p['name_en'])}, {q(p['name_ar'])}, {q(p['edition'])}, {q(p['effective'])}, "
            f"{q(p['ftype'])}, 75, {p['core_full']}, {p['min_pct']}) on conflict (id) do update set "
            "name_en = excluded.name_en, name_ar = excluded.name_ar, edition = excluded.edition, "
            "effective_date = excluded.effective_date, pass_threshold_pct = excluded.pass_threshold_pct, "
            "core_must_be_full = excluded.core_must_be_full, min_standard_pct = excluded.min_standard_pct;"
        )
        chap_ids = {}
        for i, (cc, en, ar, svc) in enumerate(p["chapters"], 1):
            cid = uid(pcode, cc)
            chap_ids[cc] = cid
            sql.append(
                "insert into chapters (id, program_id, code, title_en, title_ar, sort_order, linked_service) values "
                f"({q(cid)}, {q(pid)}, {q(cc)}, {q(en)}, {q(ar)}, {i}, {q(svc) if svc else 'null'}) "
                "on conflict (id) do update set title_en = excluded.title_en, title_ar = excluded.title_ar, "
                "sort_order = excluded.sort_order, linked_service = excluded.linked_service;"
            )
        std_codes = {s["code"]: [x["code"] for x in s["subs"]] for s in data}
        sub_codes = {x["code"] for s in data for x in s["subs"]}
        evidence = evidence_from_guide(std_codes, sub_codes) if pcode == "DENTAL_2022" else {}
        n_std = n_sub = 0
        order_in_chapter = {}
        for s in data:
            cc = s["code"].split(".")[0]
            if cc not in chap_ids:
                print("unknown chapter", s["code"], file=sys.stderr)
                continue
            order_in_chapter[cc] = order_in_chapter.get(cc, 0) + 1
            sid = uid(pcode, s["code"])
            core = s.get("core") or s["code"] in p["core"]
            sql.append(
                "insert into standards (id, chapter_id, code, statement_en, explanation_en, is_core, sort_order) values "
                f"({q(sid)}, {q(chap_ids[cc])}, {q(s['code'])}, {q(clean(s['stmt']))}, "
                f"{q(clean(s['exp'])) if clean(s['exp']) else 'null'}, {'true' if core else 'false'}, {order_in_chapter[cc]}) "
                "on conflict (id) do update set statement_en = excluded.statement_en, "
                "explanation_en = excluded.explanation_en, is_core = excluded.is_core, sort_order = excluded.sort_order;"
            )
            n_std += 1
            for j, x in enumerate(s["subs"], 1):
                ev = sorted(evidence.get(x["code"], []))
                ev_sql = "'{" + ",".join(ev) + "}'::evidence_method[]"
                sql.append(
                    "insert into substandards (id, standard_id, code, text_en, evidence_methods, sort_order) values "
                    f"({q(uid(pcode, x['code']))}, {q(sid)}, {q(x['code'])}, {q(clean(x['text']))}, {ev_sql}, {j}) "
                    "on conflict (id) do update set text_en = excluded.text_en, "
                    "evidence_methods = excluded.evidence_methods, sort_order = excluded.sort_order;"
                )
                n_sub += 1
        report.append(f"{pcode}: {n_std} standards, {n_sub} substandards, "
                      f"core={sorted(c for c in std_codes if c in p['core'] or any(s['core'] for s in data if s['code']==c))}, "
                      f"evidence-tagged subs={len(evidence)}")

        if pcode == "DENTAL_2022":
            for k, (src, num, en, ar, refs) in enumerate(DENTAL_DOCS, 1):
                first = refs.split(",")[0].strip()
                std_code = ".".join(first.split(".")[:2])
                std_id = uid(pcode, std_code) if std_code in std_codes else None
                sql.append(
                    "insert into required_documents (id, program_id, standard_id, name_en, name_ar, is_offsite, "
                    "sort_order, source, related_refs) values "
                    f"({q(uid(pcode, 'doc', src, str(num)))}, {q(pid)}, {q(std_id) if std_id else 'null'}, {q(en)}, {q(ar)}, "
                    f"{'true' if src == 'offsite' else 'false'}, {k}, {q(src)}, {q(refs)}) "
                    "on conflict (id) do update set name_en = excluded.name_en, name_ar = excluded.name_ar, "
                    "standard_id = excluded.standard_id, sort_order = excluded.sort_order, "
                    "source = excluded.source, related_refs = excluded.related_refs;"
                )
            report.append(f"DENTAL_2022 required documents: {len(DENTAL_DOCS)}")
    sql.append("commit;")
    out = PRIV / "seed_standards.sql"
    out.write_text("\n".join(sql) + "\n", encoding="utf8")
    print("\n".join(report))
    print("written", out, f"{out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
