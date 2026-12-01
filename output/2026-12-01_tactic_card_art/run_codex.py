"""작전 카드 그림 Codex 발주 — python run.py <tag> id1 id2 ...  (5개 동시)
결과: <repo>/output/2026-12-01_tactic_card_art/<tag>/<id>.png"""
import sys, os, json, glob, shutil, subprocess, time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from prompts import COMMON, SCENES

REPO = r"c:\Users\user\Desktop\python_text\git\TheSevenSimulationRPG"
HOME = os.path.expanduser("~")
CX = sorted(glob.glob(os.path.join(HOME, ".vscode", "extensions", "openai.chatgpt-*-win32-x64")))[-1] + r"\bin\windows-x86_64\codex.exe"
ANCHORS = [os.path.join(HERE, "anchor_duel.png"), os.path.join(HERE, "anchor_trojan.png")]
GEN = os.path.join(HOME, ".codex", "generated_images")

def one(tag, cid, extra=""):
    wd = os.path.join(HERE, "run", tag, cid)
    os.makedirs(wd, exist_ok=True)
    prompt = COMMON + SCENES[cid] + (("\n\n" + extra) if extra else "") + "\n\nGenerate the image now and reply only with the saved image path."
    open(os.path.join(wd, "prompt.txt"), "w", encoding="utf-8").write(prompt)
    args = [CX, "exec", "-s", "read-only", "-C", wd, "--skip-git-repo-check", "-c", 'model_reasoning_effort="low"', "--json", "-o", os.path.join(wd, "last.txt")]
    for a in ANCHORS:
        args += ["-i", a]
    args += ["-"]
    t0 = time.time()
    with open(os.path.join(wd, "events.jsonl"), "w", encoding="utf-8") as ev:
        p = subprocess.run(args, input=prompt.encode("utf-8"), stdout=ev, stderr=subprocess.PIPE, timeout=900)
    # 그림 찾기 — thread_id 폴더의 가장 새 png
    tid = None
    for line in open(os.path.join(wd, "events.jsonl"), encoding="utf-8", errors="ignore"):
        try:
            d = json.loads(line)
        except Exception:
            continue
        tid = d.get("thread_id") or tid
        if tid:
            break
    found = None
    if tid:
        pngs = sorted(glob.glob(os.path.join(GEN, tid, "*.png")), key=os.path.getmtime)
        if pngs:
            found = pngs[-1]
    if not found:
        return cid, None, round(time.time() - t0), p.returncode, p.stderr.decode("utf-8", "ignore")[-300:]
    out = os.path.join(REPO, "output", "2026-12-01_tactic_card_art", tag)
    os.makedirs(out, exist_ok=True)
    shutil.copy2(found, os.path.join(out, cid + ".png"))
    return cid, found, round(time.time() - t0), p.returncode, ""

if __name__ == "__main__":
    tag = sys.argv[1]
    ids = sys.argv[2:]
    extra = os.environ.get("TC_EXTRA", "")
    with ThreadPoolExecutor(5) as ex:
        for r in ex.map(lambda c: one(tag, c, extra), ids):
            print(r, flush=True)
