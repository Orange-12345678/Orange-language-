# Runs an Orange+ program in a terminal: `orange program.orangeplus`.
# It stands in for the parts of the page that Orange Studio provides. Text programs, input() and
# Wait work; games and drawing open in a window instead.
import ast, asyncio, os, sys, types

HERE = os.path.dirname(os.path.abspath(__file__))
js = types.ModuleType("js")

def _needs_studio(*_args, **_kwargs):
    # games and drawing need a window: exit code 75 tells the `orange` command to open one
    sys.stdout.flush()
    raise SystemExit(75)

for name in ("orangeDraw", "orangeSetCanvas", "orangeBlit", "orangeImageInfo", "orangeMakeText"):
    setattr(js, name, _needs_studio)
js.orangeEvents = lambda a=None: [] if a is None else ([0, 0] if a == "mouse_pos" else False)
js.orangeStopFlag = lambda: False
js.orangeEndFrame = lambda: None
js.orangeKeyPressed = lambda k: False
js.orangeClicked = lambda: False
js.orangeSound = lambda *a: None
js.orangeWarn = lambda t: print("warning: " + str(t), file=sys.stderr)
class _Window:
    @staticmethod
    def prompt(p=""):
        return input(str(p))
js.window = _Window
sys.modules["js"] = js

async def orangeInput(prompt=""):
    return input(str(prompt))

async def orangeWait(seconds):
    await asyncio.sleep(max(0.0, float(seconds or 0)))

def main():
    program_file, code_file = sys.argv[1], sys.argv[2]
    project = os.path.dirname(os.path.abspath(program_file))
    g = {"__name__": "__main__", "__file__": program_file}
    exec(open(os.path.join(HERE, "pygame_shim.py"), encoding="utf-8").read(), g)
    exec(open(os.path.join(HERE, "orange_prelude.py"), encoding="utf-8").read(), g)
    g["orangeInput"] = orangeInput
    g["orangeWait"] = orangeWait
    g["_orange_begin"]()
    sys.path.insert(0, os.path.dirname(code_file))  # translated .orangeplus files next to it
    sys.path.insert(1, project)
    code = open(code_file, encoding="utf-8").read()
    compiled = compile(code, program_file, "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
    async def go():
        r = eval(compiled, g)
        if asyncio.iscoroutine(r):
            await r
    try:
        asyncio.run(go())
    except KeyboardInterrupt:
        sys.exit(130)

main()
