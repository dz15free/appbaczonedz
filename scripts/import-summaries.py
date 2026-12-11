"""استيراد ملخّصات BacZone إلى الموقع — بلا نسخ مكرّرة.

    python -I scripts/import-summaries.py <مجلّد الحزمة BacZone-Library>

ما يفعله:
  • يقرأ index/import_ready.json و index/coverage_dashboard.csv من الحزمة
    (بيانات فقط — لا يُنفَّذ شيء منها).
  • يتحقّق من sha256 لكلّ ملفّ قبل أيّ نسخ؛ ملفّ لا يطابق بصمته يُرفض.
  • تحديث لا إضافة: المفتاح هو `id`.
      - id موجود وsha256 نفسه  ← لا شيء (لا يُعاد نسخ الملفّ).
      - id موجود وsha256 تغيّر ← يُستبدل الملفّ في مكانه وتُحدَّث النسخة والتاريخ.
      - id جديد                ← يُضاف.
      - ملفّ بصمته مطابقة لمورد آخر بمعرّف مختلف ← يُرفض (نسخة مكرّرة).
      - مورد موجود عندنا وغاب عن الحزمة ← يبقى كما هو (لا حذف آلياً).
  • الملفّ يُخدم من رابط ثابت لا يتغيّر مع النسخ: /summaries/files/<slug>.pdf
    (و`?v=<أوّل 10 من البصمة>` في الروابط يكسر ذاكرة المتصفّح عند التحديث).

يكتب:
  src/features/summaries/summaries-data.json  ← مصدر صفحات الموقع
  public/summaries/index.json                 ← فهرس مضغوط لتطبيق الهاتف
"""
import csv
import datetime
import hashlib
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "src", "features", "summaries", "summaries-data.json")
FILES = os.path.join(ROOT, "public", "summaries", "files")
APP_INDEX = os.path.join(ROOT, "public", "summaries", "index.json")

STREAMS = ["علوم تجريبية", "رياضيات", "تقني رياضي", "تسيير واقتصاد", "آداب وفلسفة", "لغات أجنبية"]


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def slug_of(item_id):
    s = item_id.lower()
    s = re.sub(r"^bz-", "", s)
    s = re.sub(r"-sum$", "", s)
    if not re.fullmatch(r"[a-z0-9-]+", s):
        raise ValueError(f"معرّف غير صالح للرابط: {item_id}")
    return s


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    pkg = os.path.abspath(sys.argv[1])
    items = json.load(open(os.path.join(pkg, "index", "import_ready.json"), encoding="utf-8"))["items"]

    coef = {}
    with open(os.path.join(pkg, "index", "coverage_dashboard.csv"), encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            for track in row["track_ids"].split(";"):
                if track.strip() and row["coefficient"].strip():
                    coef[(row["stream"], track.strip())] = int(float(row["coefficient"]))

    existing = json.load(open(DATA, encoding="utf-8")) if os.path.exists(DATA) else []
    by_id = {e["id"]: e for e in existing}
    by_sha = {e["sha256"]: e["id"] for e in existing}
    today = datetime.date.today().isoformat()
    os.makedirs(FILES, exist_ok=True)
    added = updated = same = 0
    rejected = []

    for it in items:
        if it.get("fileType") != "pdf" or it.get("isPaid"):
            rejected.append((it["id"], "ليس PDF مجّانياً"))
            continue
        streams = [s for s in str(it["streams"]).split("|") if s]
        if not streams or any(s not in STREAMS for s in streams):
            rejected.append((it["id"], f"شعبة غير معروفة: {it['streams']}"))
            continue
        src = os.path.normpath(os.path.join(pkg, it["fileUrl"]))
        if not src.startswith(pkg + os.sep) or not os.path.isfile(src):
            rejected.append((it["id"], "الملفّ غير موجود داخل الحزمة"))
            continue
        digest = sha(src)
        if digest != it["sha256"]:
            rejected.append((it["id"], "sha256 لا يطابق الملفّ"))
            continue
        if by_sha.get(digest, it["id"]) != it["id"]:
            rejected.append((it["id"], f"نسخة مكرّرة من {by_sha[digest]}"))
            continue

        slug = slug_of(it["id"])
        dest = os.path.join(FILES, f"{slug}.pdf")
        old = by_id.get(it["id"])
        if old and old["sha256"] == digest and os.path.isfile(dest):
            same += 1
            continue

        shutil.copyfile(src, dest)
        if sha(dest) != digest:
            sys.exit(f"فشل النسخ: {it['id']}")
        entry = {
            "id": it["id"],
            "slug": slug,
            "title": it["title"].strip(),
            "subject": it["subject"].strip(),
            "unit": it["chapter"].strip(),
            "unitNo": int(it["unit_no"]),
            "streams": streams,
            "track": it["track_id"],
            "lessons": [l for l in str(it["lesson_ids"]).split(";") if l],
            "coef": {s: coef[(s, it["track_id"])] for s in streams if (s, it["track_id"]) in coef},
            "pages": int(it["pages"]),
            "sha256": digest,
            "version": str(it["version"]),
            "addedAt": old["addedAt"] if old else today,
            "updatedAt": today,
        }
        if old:
            by_sha.pop(old["sha256"], None)
            updated += 1
        else:
            added += 1
        by_id[it["id"]] = entry
        by_sha[digest] = it["id"]

    out = sorted(by_id.values(), key=lambda e: (e["track"], e["unitNo"], e["id"]))
    os.makedirs(os.path.dirname(DATA), exist_ok=True)
    with open(DATA, "w", encoding="utf-8", newline="\n") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    app = [
        {k: e[k] for k in ("id", "slug", "title", "subject", "unit", "unitNo", "streams", "track", "lessons", "coef", "pages", "version")}
        | {"file": f"/summaries/files/{e['slug']}.pdf?v={e['sha256'][:10]}"}
        for e in out
    ]
    with open(APP_INDEX, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"v": max(e["updatedAt"] for e in out), "items": app}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"أُضيف {added} · حُدِّث {updated} · بلا تغيير {same} · مرفوض {len(rejected)} · المجموع {len(out)}")
    for rid, why in rejected:
        print(f"  ✗ {rid}: {why}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
