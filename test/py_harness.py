# Runs translated Orange Python the way Pyodide's runPythonAsync does (top-level await allowed),
# with a fake `js` module standing in for the studio page.
import ast, asyncio, sys, types, json
calls = []
stop = {"flag": False, "after_frames": None}
frames = {"n": 0}
js = types.ModuleType("js")
def rec(name):
    def f(*a):
        calls.append([name, *[x if isinstance(x, (int, float, str, bool)) or x is None else str(x) for x in a]])
        return None
    return f
js.orangeDraw = rec("draw"); js.orangeSetCanvas = rec("canvas"); js.orangeBlit = rec("blit")
js.orangeImageInfo = lambda p: [10, 10]; js.orangeMakeText = lambda t, s, c: ["id", 5, 5]
keys_down = set(sys.argv[2].split(",")) if len(sys.argv) > 2 and sys.argv[2] else set()
def events(a=None):
    if a is None: return []
    if a == "mouse_pos": return [7, 9]
    if a.startswith("mouse_"): return False
    return a[4:] in keys_down
js.orangeEvents = events
stop_after = int(sys.argv[3]) if len(sys.argv) > 3 else 0
flag_calls = {"n": 0}
def stop_flag():
    flag_calls["n"] += 1
    if stop_after and flag_calls["n"] >= stop_after: stop["flag"] = True
    return stop["flag"]
js.orangeStopFlag = stop_flag
def end_frame():
    frames["n"] += 1
    if frames["n"] >= 5: stop["flag"] = True  # stop forever loops after a few frames
js.orangeEndFrame = end_frame
js.orangeKeyPressed = lambda k: k in keys_down
js.orangeClicked = lambda: False
js.orangeSound = rec("sound")
js.orangeWarn = lambda t: print("WARN:" + t)
sys.modules["js"] = js
g = {"__name__": "__main__"}
shim = open(sys.argv[1] + "/pygame_shim.py").read()
prelude = open(sys.argv[1] + "/orange_prelude.py").read()
async def orangeWait(s): calls.append(["wait", s])
async def orangeInput(p=""): calls.append(["input", p]); return "Ada"
class FakeWindow:
    @staticmethod
    def prompt(p): calls.append(["prompt", p]); return "Bo"
js.window = FakeWindow
async def main():
    exec(shim, g); exec(prelude, g)
    g["orangeWait"] = orangeWait; g["orangeInput"] = orangeInput
    if len(sys.argv) > 4: g["_ORANGE_FROZEN_LIMIT"] = float(sys.argv[4])
    g["_orange_begin"]()
    code = sys.stdin.read()
    co = compile(code, "<exec>", "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
    r = eval(co, g)
    if asyncio.iscoroutine(r): await r
try:
    asyncio.run(main())
except Exception as e:
    print("ERROR:" + type(e).__name__ + ":" + str(e))
print("CALLS:" + json.dumps(calls))
