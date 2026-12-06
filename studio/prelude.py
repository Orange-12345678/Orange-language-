
# ---------- Orange keywords for the Python side ----------
# Loaded after the pygame layer. Code written with Orange keywords is translated to Python that
# calls these helpers (see orangeToPython in the studio).
import random as _orange_random, time as _orange_time
from js import orangeStopFlag, orangeEndFrame, orangeKeyPressed, orangeClicked, orangeSound, orangeWarn

class OrangeStopped(Exception):
    """Raised when you press Stop."""

class OrangeTooLong(Exception):
    """A loop inside a function kept the page frozen for too long."""

true = True
false = False
nil = None

def _orange_text(v, nested=False):
    if v is True: return "true"
    if v is False: return "false"
    if v is None: return "nil"
    if isinstance(v, float):
        r = float(f"{v:.12g}")
        return str(int(r)) if r.is_integer() and abs(r) < 1e16 else repr(r)
    if isinstance(v, str): return '"' + v + '"' if nested else v
    if isinstance(v, OrangeList): return "List;(" + ", ".join(_orange_text(x, True) for x in v) + ")"
    return str(v)

def Write(*values):
    print(" ".join(_orange_text(v) for v in values))

def warn(*values):
    orangeWarn(" ".join(_orange_text(v) for v in values))

_orange_labels = {}
def _orange_save(label, *values):
    _orange_labels[label] = " ".join(_orange_text(v) for v in values)
def _orange_show(label):
    if label not in _orange_labels:
        raise NameError(f"there is no Write.{label} yet; save it first with Write.{label}(\"...\")")
    print(_orange_labels[label])

def _orange_word(get, word):
    try:
        return get()
    except NameError:
        return word

class OrangeList(list):
    """List;(1, 2, 3): a Python list with Orange's add / remove / length / contains."""
    def add(self, value): self.append(value)
    def remove(self, spot): return self.pop(spot)
    def length(self): return len(self)
    def contains(self, value): return value in self
    def __repr__(self): return _orange_text(self)

def List(*values):
    return OrangeList(values)

class OrangeItem:
    def __init__(self, name): object.__setattr__(self, "_name", name)
    def __repr__(self):
        props = ", ".join(f"{k}: {_orange_text(v, True)}" for k, v in vars(self).items() if k != "_name")
        return f"item {self._name} {{{props}}}"
    def __getattr__(self, name):
        raise AttributeError(f"the item {self._name} has no `{name}` yet")

def _orange_item(name):
    return OrangeItem(name)

math.random = _orange_random.random
math.randomInt = _orange_random.randint

class _OrangeStore:
    def __init__(self, name): self._name = name; self._data = {}
    def set(self, key, value): self._data[key] = value
    def get(self, key): return self._data.get(key)
    def has(self, key): return key in self._data
    def remove(self, key): self._data.pop(key, None)
    def keys(self): return OrangeList(self._data.keys())
    def __repr__(self): return f"<{self._name}>"

class _OrangeTextService(_OrangeStore):
    def upper(self, t): return str(t).upper()
    def lower(self, t): return str(t).lower()
    def trim(self, t): return str(t).strip()
    def length(self, t): return len(str(t))
    def contains(self, t, part): return str(part) in str(t)
    def replace(self, t, a, b): return str(t).replace(str(a), str(b))
    def split(self, t, sep): return OrangeList(str(t).split(str(sep)))
    def join(self, items, sep): return str(sep).join(_orange_text(x) for x in items)

textservice = _OrangeTextService("textservice")
networkservice = _OrangeStore("networkservice")
userservice = _OrangeStore("userservice")

class _OrangeScore:
    def __init__(self): self.value = 0
    def add(self, n): self.value += n
    def set(self, n): self.value = n
    def reset(self): self.value = 0
    def __repr__(self): return f"<score {self.value}>"
score = _OrangeScore()

# ----- running, stopping and frames -----
_orange_last_yield = _orange_time.monotonic()

def _orange_begin():
    """Called by the studio right before your code runs."""
    global _orange_last_yield
    _orange_last_yield = _orange_time.monotonic()

def _orange_check_stop():
    if orangeStopFlag():
        raise OrangeStopped("Stopped.")

async def _orange_tick():
    """Lets the page breathe during long loops, so Stop and the editor keep working."""
    global _orange_last_yield
    _orange_check_stop()
    now = _orange_time.monotonic()
    if now - _orange_last_yield > 0.03:
        _orange_last_yield = now
        await asyncio.sleep(0)
    return True

async def _orange_frame():
    """One turn of `forever`: wait for the next frame (about 60 per second)."""
    _orange_check_stop()
    orangeEndFrame()
    await asyncio.sleep(1 / 60)
    _orange_check_stop()
    return True

async def _orange_aiter(items):
    """A `for` loop in the main script: same items, but Stop keeps working."""
    for x in items:
        await _orange_tick()
        yield x

_ORANGE_FROZEN_LIMIT = 20
def _orange_guard():
    """Loops inside functions can't pause, so they can only be stopped by a time limit."""
    if _orange_time.monotonic() - _orange_last_yield > _ORANGE_FROZEN_LIMIT:
        raise OrangeTooLong(f"a loop inside a function ran for {_ORANGE_FROZEN_LIMIT} seconds without a break, so Orange stopped it to unfreeze the page")
    return True

def _orange_guard_iter(items):
    for x in items:
        _orange_guard()
        yield x

def _orange_input_sync(prompt=""):
    """input() inside a function: functions can't wait for the Terminal, so a pop-up box asks instead."""
    from js import window
    answer = window.prompt(str(prompt))
    return "" if answer is None else str(answer)

def _orange_tick_sync(clock, fps=60):
    return int(1000 / max(1, int(fps)))

def _orange_repeat_value(v):
    if isinstance(v, bool): return v
    if isinstance(v, int) and v >= 0: return v
    raise TypeError(f"repeat needs a whole number like repeat(3) or a true/false test like repeat(x < 10), but got {_orange_text(v, True)}")

async def _orange_repeat(get):
    v = _orange_repeat_value(get())
    if isinstance(v, bool):
        while v:
            await _orange_tick()
            yield None
            v = _orange_repeat_value(get())
        return
    for _ in range(v):
        await _orange_tick()
        yield None

def _orange_repeat_sync(get):
    v = _orange_repeat_value(get())
    if isinstance(v, bool):
        while v:
            _orange_guard()
            yield None
            v = _orange_repeat_value(get())
        return
    for _ in range(v):
        _orange_guard()
        yield None

# ----- games: canvas, Draw, key, mouse, touching, sound -----
def canvas(width, height):
    if not (isinstance(width, int) and isinstance(height, int) and 1 <= width <= 2000 and 1 <= height <= 2000):
        raise ValueError("canvas(width, height) needs whole numbers from 1 to 2000, like canvas(400, 300)")
    global current_surface
    orangeSetCanvas(width, height)
    current_surface = Surface(width, height)
    return current_surface

class _OrangeDraw:
    def clear(self, color): orangeDraw("clear", 0, 0, 0, 0, str(color))
    def rect(self, x, y, width, height, color): orangeDraw("rect", x, y, width, height, str(color))
    def circle(self, x, y, radius, color): orangeDraw("circle", x, y, radius, 0, str(color))
    def line(self, x1, y1, x2, y2, color): orangeDraw("line", x1, y1, x2, y2, str(color), 2)
    def text(self, words, x, y, color="white"): orangeDraw("text", x, y, 0, 0, str(color), 0, _orange_text(words))
    def item(self, thing, x, y, width, height):
        colors = getattr(thing, "__dict__", {}).get("colors", "gray")
        if isinstance(colors, (list, tuple)):
            band = height / max(1, len(colors))
            for i, c in enumerate(colors): orangeDraw("rect", x, y + i * band, width, band + 0.5, str(c))
        else:
            orangeDraw("rect", x, y, width, height, str(colors))
Draw = _OrangeDraw()

class _OrangeKey:
    def down(self, name): return bool(orangeEvents("key_" + str(name).lower()))
    def pressed(self, name): return bool(orangeKeyPressed(str(name).lower()))
key = _OrangeKey()

class _OrangeMouse:
    @property
    def x(self): return orangeEvents("mouse_pos")[0]
    @property
    def y(self): return orangeEvents("mouse_pos")[1]
    @property
    def down(self): return bool(orangeEvents("mouse_1"))
    @property
    def clicked(self): return bool(orangeClicked())
mouse = _OrangeMouse()

def touching(a, b):
    def box(o):
        try:
            return (o.x, o.y, o.width, o.height)
        except AttributeError:
            raise TypeError("touching(a, b) needs two things with x, y, width and height (items or pygame Rects)")
    ax, ay, aw, ah = box(a); bx, by, bw, bh = box(b)
    return ax < bx + bw and bx < ax + aw and ay < by + bh and by < ay + ah

class _OrangeSound:
    def beep(self, pitch=440, seconds=0.2): orangeSound("beep", float(pitch), float(seconds))
    def play(self, name):
        if name not in ("coin", "jump", "hit", "win", "lose"):
            raise ValueError(f'sound.play doesn\'t know "{name}" (try coin, jump, hit, win or lose)')
        orangeSound(name, 0, 0)
sound = _OrangeSound()

def _orange_web_only(name):
    def f(*args, **kwargs):
        raise NotImplementedError(f"{name}() makes web pages, which only work in the Orange tab for now. In Python, use print/Write for text and pygame for windows.")
    return f
page = _orange_web_only("page"); heading = _orange_web_only("heading"); text = _orange_web_only("text")
button = _orange_web_only("button"); link = _orange_web_only("link"); image = _orange_web_only("image"); style = _orange_web_only("style")
